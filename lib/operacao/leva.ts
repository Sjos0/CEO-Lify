// Uma leva de visitantes: só coordena os outros módulos.
import { type Loja } from '@/lib/produtos';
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
import { sortearCliente, fatorPreco, quantidade, chanceDoCliente, MAX_UNIDADES } from '@/lib/operacao/clientes';

/** Uma leva de visitantes no instante `t`. Altera a loja e os itens recebidos. */
export function simularLeva(c: Empresa, itens: Item[], equipe: Funcionario[], t: number, rodada: number, sorte: () => number = Math.random, bonus: Bonus = { mkt: 0, fin: 0 }) {
  const loja = c.offerId as Loja;
  gerarContas(c, equipe, rodada);
  const ativa: EquipeAtiva = new Map(atrasadas(c, rodada).length ? [] : equipe.map((e) => [e.funcao, e]));
  const eventos: Evento[] = [];
  revisarSalarios(c, equipe, rodada, t, eventos);
  trabalharEquipe(c, itens, equipe, ativa, t, rodada, eventos);

  const { total, vindos } = sortearChegadas(c, t, rodada, sorte, bonus.mkt, itens);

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
  const precos = itens.flatMap((i) => Object.values(i.areas).filter((x) => x!.qtd > 0).map((x) => precoVenda(i.cost, x!.margem)));
  const precoMedio = precos.reduce((x, y) => x + y, 0) / (precos.length || 1);
  for (let v = 0; v < total; v++) {
    const escolha = escolherProduto(loja, itens, sorte);
    const atendimento = atender(v);
    const visitante = atendimento.nome;
    if (!escolha) {
      atendimento.vazio();
      continue;
    }
    const cli = sortearCliente(precoMedio, sorte);
    // O cliente avalia a qualidade do que está na loja, não a do catálogo.
    const olhar = ({ alvo, vaga, produto: base }: NonNullable<typeof escolha>) => {
      const produto = { ...base, estrelas: Math.round(qualidadeDe(alvo.i, base) * 10) / 10 };
      const percebida = margemPercebida(alvo.i, base, vaga.margem);
      return { alvo, vaga, base, produto, percebida, preco: precoVenda(alvo.i.cost, vaga.margem), caro: fatorPreco(loja, cli, percebida, produto.estrelas) < 0.6 };
    };
    const primeiro = olhar(escolha);
    const onde = AREAS.find((a) => a.id === primeiro.alvo.a.id)!.nome;
    const { interessado, convencido } = avaliarInteresse(loja, cli, primeiro.percebida, primeiro.produto, vendedor, condicoes, sorte);
    if (!interessado || primeiro.preco > cli.orcamento) {
      atendimento.semInteresse({ produto: primeiro.produto, preco: primeiro.preco, caro: primeiro.caro, semDinheiro: interessado, onde, area: primeiro.alvo.a.id });
      continue;
    }

    // Monta a cesta: outros produtos só entram se também agradarem e couberem no bolso.
    const cesta: (ReturnType<typeof olhar> & { n: number })[] = [];
    let cheio = 0, unidadesCesta = 0;
    const levar = (x: ReturnType<typeof olhar>) => {
      // Uma linha sai de um lote só: o que está à venda.
      const cabe = Math.floor((cli.orcamento - cheio) / x.preco);
      const n = Math.min(quantidade(sorte), x.vaga.qtd, x.alvo.i.lotes?.[0].n ?? x.vaga.qtd, MAX_UNIDADES - unidadesCesta, cabe);
      if (n < 1) return;
      cesta.push({ ...x, n });
      cheio = centavos(cheio + x.preco * n);
      unidadesCesta += n;
    };
    levar(primeiro);
    const vistos = new Set([primeiro.alvo.i.productId]);
    for (let k = 1; k < cli.variedade; k++) {
      const outro = escolherProduto(loja, itens.filter((i) => !vistos.has(i.productId)), sorte);
      if (!outro) break;
      vistos.add(outro.alvo.i.productId);
      const x = olhar(outro);
      // Já está comprando: decide o extra com mais facilidade, mas não ignora o preço.
      if (sorte() < Math.min(0.95, 1.8 * chanceDoCliente(loja, cli, x.percebida, x.produto.estrelas))) levar(x);
    }
    const item = cesta.map((x) => `${x.n}x ${x.produto.nome}`).join(' + ');
    const n = unidadesCesta;
    const desistir = (motivo: string) => {
      atendimento.desistiu(primeiro.produto, item, cheio, motivo);
      eventos.push({ t, produto: primeiro.alvo.i.productId, msg: `❌ ${visitante} cancelou ${item} (${reais(cheio)})`, detalhes: [`Motivo: ${motivo}.`, 'Os produtos continuam na loja.'] });
    };

    const pagamento = escolherPagamento(c, condicoes, cheio, sorte);
    if (pagamento.desistiu !== undefined) { desistir(pagamento.desistiu); continue; }
    const { depois, recusa, valor } = pagamento;

    const faltouUnidade = primeiro.vaga.qtd === 1;
    const custo = cesta.reduce((s, x) => s + x.alvo.i.cost * x.n, 0);
    compradores++; unidades += n; receita += valor; bruto += valor; lucro += valor - custo;
    c.doPrazo.total += cheio;
    const detalhes = [
      ...cesta.map((x) => `Produto: ${x.n}x ${x.produto.nome} · ${reais(x.preco)} cada`),
      `Total (${n} un.): ${reais(cheio)}`,
    ];
    const posPagamento = detalhes.length;
    const fechado = fecharPagamento(c, pagamento, regras, { cheio, item, t, visitante, rodada, detalhes, aReceber });
    const { forma } = fechado;
    fiado += fechado.fiado;
    for (const v of fechado.entradas) avista += v;
    receita += fechado.extra; lucro += fechado.extra;
    if (convencido) detalhes.push(`${quem(vendedor!)} convenceu o cliente.`);
    detalhes.splice(posPagamento, 0, `Pagamento: ${forma}`);
    atendimento.comprou({ produto: primeiro.produto, outros: cesta.slice(1).map((x) => x.alvo.i.productId), item, forma, preco: cheio, caro: cesta.some((x) => x.caro), convencido, recusa, faltouUnidade, area: primeiro.alvo.a.id });
    for (const x of cesta) {
      const { alvo, vaga } = x;
      vaga.qtd -= x.n;
      alvo.i.vendidos = (alvo.i.vendidos ?? 0) + x.n;
      // Quanto cada funcionário viabilizou nesta venda (margem do que passou pela mão dele).
      const ganho = x.preco - alvo.i.cost;
      for (const [funcao, campo] of [['comprador', 'comprado'], ['repositor', 'reposto']] as const) {
        const usadas = Math.min(x.n, alvo.i[campo] ?? 0);
        if (usadas && ativa.get(funcao)) { gerou(c, funcao, ganho * usadas); alvo.i[campo]! -= usadas; }
      }
      if (convencido) gerou(c, 'vendedor', ganho * x.n);
      if (depois) gerou(c, 'caixa', ganho * x.n);
      if (alvo.i.lotes) {
        const antes = alvo.i.qualidade;
        Object.assign(alvo.i, comLotes(tirarDe(alvo.i.lotes, x.n).resto, alvo.i, x.base.estrelas));
        // Acabou o lote antigo: as queixas de qualidade sobre ele não valem para o novo.
        if (alvo.i.qualidade !== antes) delete c.lote?.criticas?.[alvo.i.productId]?.qualidade;
      }
    }
    eventos.push({ t, produto: primeiro.alvo.i.productId, msg: `✅ ${visitante} comprou ${item} por ${reais(valor)} · ${forma}`, detalhes });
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
