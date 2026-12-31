// Uma leva de visitantes: só coordena os outros módulos.
import { MARGEM_SUGERIDA, type Loja } from '@/lib/produtos';
import { gerou } from '@/lib/aprendizado';
import type { Evento, Hora, Item, Empresa, Funcionario, EquipeAtiva } from '@/lib/dominio/tipos';
import { AREAS } from '@/lib/dominio/constantes';
import { centavos, reais, precoVenda, atrasadas, qualidadeDe, margemPercebida, comLotes, tirarDe } from '@/lib/dominio/regras';
import { anotar, gerarContas } from '@/lib/operacao/contas';
import { quem, revisarSalarios, trabalharEquipe } from '@/lib/operacao/funcionarios';
import type { Bonus } from '@/lib/dominio/rede';
import { coletor, processarSinais } from '@/lib/operacao/feedbacks';
import { condicoesPrazo, escolherPagamento, fecharPagamento, agendarParcelas, type AReceber } from '@/lib/operacao/pagamentos';
import { receberVencidos } from '@/lib/operacao/recebimentos';
import { sortearChegadas, escolherProduto, avaliarInteresse } from '@/lib/operacao/visitantes';

/** Uma leva de visitantes no instante `t`. Altera a loja e os itens recebidos. */
export function simularLeva(c: Empresa, itens: Item[], equipe: Funcionario[], t: number, rodada: number, sorte: () => number = Math.random, bonus: Bonus = { mkt: 0, fin: 0 }) {
  const loja = c.offerId as Loja;
  gerarContas(c, equipe, rodada);
  const ativa: EquipeAtiva = new Map(atrasadas(c, rodada).length ? [] : equipe.map((e) => [e.funcao, e]));
  const eventos: Evento[] = [];
  revisarSalarios(c, equipe, rodada, t, eventos);
  trabalharEquipe(c, itens, equipe, ativa, t, rodada, eventos);

  const { total, vindos } = sortearChegadas(c, t, rodada, sorte, bonus.mkt);

  const vendedor = ativa.get('vendedor');
  // Vendas a prazo só existem com Operador de Caixa ativo; ele recebe o que venceu.
  const operador = ativa.get('caixa');
  const condicoes = condicoesPrazo(c, operador);
  const { regras } = condicoes;
  if (c.doPrazo?.rodada !== rodada) c.doPrazo = { rodada, total: 0, prazo: 0 };
  const recebido = receberVencidos(c, rodada, t, sorte, eventos, atrasadas(c, rodada).length ? 0 : bonus.fin);
  const aReceber: AReceber = new Map();
  let fiado = 0, avista = 0, bruto = 0;
  const { feedbacks, avaliacoes, sinais, visitante: atender } = coletor(loja, itens, t);
  let compradores = 0, receita = 0, lucro = 0, unidades = 0;
  for (let v = 0; v < total; v++) {
    const escolha = escolherProduto(loja, itens, sorte);
    const atendimento = atender(v);
    const visitante = atendimento.nome;
    if (!escolha) {
      atendimento.vazio();
      continue;
    }
    const { alvo, vaga } = escolha;
    // O cliente avalia a qualidade do que está na loja, não a do catálogo.
    const produto = { ...escolha.produto, estrelas: Math.round(qualidadeDe(alvo.i, escolha.produto) * 10) / 10 };
    const percebida = margemPercebida(alvo.i, escolha.produto, vaga.margem);
    const [minima, maxima] = MARGEM_SUGERIDA[loja];
    const preco = precoVenda(alvo.i.cost, vaga.margem);
    const caro = percebida > maxima;
    const onde = AREAS.find((a) => a.id === alvo.a.id)!.nome;
    const { interessado, convencido } = avaliarInteresse(loja, percebida, produto, vendedor, condicoes, sorte);
    if (!interessado) {
      atendimento.semInteresse({ produto, vaga, percebida, preco, maxima, minima, caro, onde, area: alvo.a.id });
      continue;
    }
    // Uma venda sai de um lote só: o que está à venda.
    const n = Math.min(vaga.qtd, alvo.i.lotes?.[0].n ?? vaga.qtd, sorte() < 0.6 ? 2 : 1);
    const cheio = precoVenda(alvo.i.cost, vaga.margem) * n;
    const item = `${n}x ${produto.nome}`;
    const desistir = (motivo: string) => {
      atendimento.desistiu(produto, item, cheio, motivo);
      eventos.push({ t, produto: alvo.i.productId, msg: `❌ ${visitante} cancelou ${item} (${reais(cheio)})`, detalhes: [`Motivo: ${motivo}.`, 'O produto continua na loja.'] });
    };

    const pagamento = escolherPagamento(c, condicoes, cheio, sorte);
    if (pagamento.desistiu !== undefined) { desistir(pagamento.desistiu); continue; }
    const { depois, recusa, valor } = pagamento;

    const faltouUnidade = n === 1 && vaga.qtd === 1;
    vaga.qtd -= n;
    alvo.i.vendidos = (alvo.i.vendidos ?? 0) + n;
    compradores++; unidades += n; receita += valor; bruto += valor; lucro += valor - alvo.i.cost * n;
    c.doPrazo.total += cheio;
    const detalhes = [`Produto: ${item}`, `Preço unitário: ${reais(cheio / n)}`, `Total (${n}x): ${reais(cheio)}`];
    const fechado = fecharPagamento(c, pagamento, regras, { cheio, item, t, visitante, rodada, detalhes, aReceber });
    const { forma } = fechado;
    fiado += fechado.fiado;
    for (const v of fechado.entradas) avista += v;
    receita += fechado.extra; lucro += fechado.extra;
    if (convencido) detalhes.push(`${quem(vendedor!)} convenceu o cliente.`);
    detalhes.splice(3, 0, `Pagamento: ${forma}`);
    atendimento.comprou({ produto, vaga, item, forma, preco, caro, convencido, recusa, faltouUnidade, area: alvo.a.id });
    // Quanto cada funcionário viabilizou nesta venda (margem do que passou pela mão dele).
    const ganho = preco - alvo.i.cost;
    for (const [funcao, campo] of [['comprador', 'comprado'], ['repositor', 'reposto']] as const) {
      const usadas = Math.min(n, alvo.i[campo] ?? 0);
      if (usadas && ativa.get(funcao)) { gerou(c, funcao, ganho * usadas); alvo.i[campo]! -= usadas; }
    }
    if (convencido) gerou(c, 'vendedor', ganho * n);
    if (depois) gerou(c, 'caixa', ganho * n);
    if (alvo.i.lotes) {
      const antes = alvo.i.qualidade;
      Object.assign(alvo.i, comLotes(tirarDe(alvo.i.lotes, n).resto, alvo.i, escolha.produto.estrelas));
      // Acabou o lote antigo: as queixas de qualidade sobre ele não valem para o novo.
      if (alvo.i.qualidade !== antes) delete c.lote?.criticas?.[alvo.i.productId]?.qualidade;
    }
    eventos.push({ t, produto: alvo.i.productId, msg: `✅ ${visitante} comprou ${item} por ${reais(valor)} · ${forma}`, detalhes });
  }
  if (total) eventos.push({ t, msg: `${total === 1 ? '1 visitante entrou' : `${total} visitantes entraram`}${vindos.length ? ` (${vindos.join(', ')})` : ''}.`, detalhes: feedbacks.map((f, n) => `Visitante ${n + 1}: ${f}`) });

  // Parte da margem que veio dos visitantes extras do Gerente de Marketing.
  if (bonus.mkt && lucro > 0) (c.ganhoRede ??= { mkt: 0, fin: 0 }).mkt += (lucro * bonus.mkt) / (1 + bonus.mkt);
  agendarParcelas(c, aReceber);
  // À vista entra o que foi pago; das vendas parceladas, só a entrada e o antecipado.
  const entrou = centavos(bruto - fiado + avista + recebido);
  c.companyCash = centavos(c.companyCash! + entrou);
  if (entrou) anotar(c, rodada, 'receita', entrou);
  const h = Math.floor(t / 3_600_000) * 3_600_000;
  const horas: Hora[] = (c.horas ??= []);
  let hora = horas.find((x) => x.h === h);
  if (!hora) horas.push((hora = { h, vendas: 0, receita: 0, lucro: 0, visitantes: 0, compradores: 0 }));
  hora.vendas += unidades; hora.visitantes += total; hora.compradores += compradores;
  hora.receita = centavos(hora.receita + receita); hora.lucro = centavos(hora.lucro + lucro);
  c.horas = horas.slice(-24);
  // `d` é a ordem de entrada na tela; o milissegundo extra deixa cada aviso único.
  eventos.forEach((e, n) => { e.d = n; e.t = t + n; });
  processarSinais(c, loja, itens, ativa, sinais, t, sorte, eventos);
  c.feed = [...eventos.reverse(), ...(c.feed ?? [])].slice(0, 150);
  c.avaliacoes = [...avaliacoes.reverse(), ...(c.avaliacoes ?? [])].slice(0, 100);
  return { visitantes: total, unidades, receita, recebido };
}
