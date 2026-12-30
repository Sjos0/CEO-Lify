// Uma leva de visitantes: só coordena os outros módulos.
import { CATALOGO, MARGEM_SUGERIDA, type Loja, type Produto } from '@/lib/produtos';
import { gerou, type Motivo } from '@/lib/aprendizado';
import type { Evento, Hora, Item } from '@/lib/dominio/tipos';
import { POR_DOIS_MIN, BASE_VISITAS, CAMPANHAS, AREAS } from '@/lib/dominio/constantes';
import { centavos, reais, precoVenda, chanceDeCompra, nivelDe, atrasadas, ativos } from '@/lib/dominio/regras';
import { anotar, gerarContas } from '@/lib/operacao/contas';
import { quem, revisarSalarios, trabalharEquipe } from '@/lib/operacao/funcionarios';
import { coletor, processarSinais } from '@/lib/operacao/feedbacks';
import { condicoesPrazo, escolherPagamento, fecharPagamento, agendarParcelas, type AReceber } from '@/lib/operacao/pagamentos';
import { receberVencidos } from '@/lib/operacao/recebimentos';

/** Sorteio de chegadas: a média se mantém, mas o número varia. */
function chegadas(media: number, sorte: () => number) {
  const limite = Math.exp(-media);
  let n = 0;
  for (let p = sorte(); p > limite; p *= sorte()) n++;
  return n;
}

/** Uma leva de visitantes no instante `t`. Altera a loja e os itens recebidos. */
export function simularLeva(c: any, itens: Item[], equipe: any[], t: number, rodada: number, sorte: () => number = Math.random) {
  const loja = c.offerId as Loja;
  gerarContas(c, equipe, rodada);
  const ativa = new Map<string, any>(atrasadas(c, rodada).length ? [] : equipe.map((e) => [e.funcao, e]));
  const eventos: Evento[] = [];
  revisarSalarios(c, equipe, rodada, t, eventos);
  trabalharEquipe(c, itens, equipe, ativa, t, rodada, eventos);

  // Mais movimento à tarde e menos de madrugada; a média do dia não muda.
  const agito = 1 + 0.5 * Math.sin((2 * Math.PI * (new Date(t).getHours() - 9)) / 24);
  const fator = BASE_VISITAS[loja] / 4;
  const origens = [
    { nome: '', media: BASE_VISITAS[loja] * (1 + 0.2 * ((c.nivelMostruario ?? 1) - 1)) },
    ...ativos(c, rodada).map((k) => {
      const s = CAMPANHAS.find((x) => x.id === k.id)!;
      return { nome: s.nome, media: s.visitas * fator };
    }),
  ];
  let total = 0;
  const vindos: string[] = [];
  for (const o of origens) {
    const n = chegadas((o.media * agito) / POR_DOIS_MIN, sorte);
    total += n;
    if (n && o.nome) vindos.push(`${n} por ${o.nome}`);
  }

  const vendedor = ativa.get('vendedor');
  // Vendas a prazo só existem com Operador de Caixa ativo; ele recebe o que venceu.
  const operador = ativa.get('caixa');
  const condicoes = condicoesPrazo(c, operador);
  const { prazo, regras, atracao } = condicoes;
  if (c.doPrazo?.rodada !== rodada) c.doPrazo = { rodada, total: 0, prazo: 0 };
  const recebido = receberVencidos(c, rodada, t, sorte, eventos);
  const aReceber: AReceber = new Map();
  let fiado = 0, avista = 0, bruto = 0;
  const { feedbacks, avaliacoes, sinais, visitante: atender } = coletor(loja, itens, t);
  let compradores = 0, receita = 0, lucro = 0, unidades = 0;
  for (let v = 0; v < total; v++) {
    const vagas = itens.flatMap((i) => AREAS.filter((a) => (i.areas[a.id]?.qtd ?? 0) > 0).map((a) => ({ i, a })));
    let dado = sorte() * vagas.reduce((s, x) => s + x.a.peso, 0);
    const alvo = vagas.find((x) => (dado -= x.a.peso) < 0);
    const vaga = alvo && alvo.i.areas[alvo.a.id]!;
    const produto = alvo && CATALOGO[loja]?.find((p) => p.id === alvo.i.productId);
    const atendimento = atender(v);
    const visitante = atendimento.nome;
    if (!vaga || !produto) {
      atendimento.vazio();
      continue;
    }
    const [minima, maxima] = MARGEM_SUGERIDA[loja];
    const preco = precoVenda(alvo.i.cost, vaga.margem);
    const caro = vaga.margem > maxima;
    const onde = AREAS.find((a) => a.id === alvo.a.id)!.nome;
    let convencido = false;
    if (sorte() >= chanceDeCompra(loja, vaga.margem, produto.estrelas) * (prazo ? atracao : 1)) {
      convencido = !!vendedor && sorte() < nivelDe(vendedor).convence;
      if (!convencido) {
        atendimento.semInteresse({ produto, vaga, preco, maxima, minima, caro, onde, area: alvo.a.id });
        continue;
      }
    }
    const n = Math.min(vaga.qtd, sorte() < 0.6 ? 2 : 1);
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
    (alvo.i as any).vendidos = ((alvo.i as any).vendidos ?? 0) + n;
    compradores++; unidades += n; receita += valor; bruto += valor; lucro += valor - alvo.i.cost * n;
    c.doPrazo.total += cheio;
    const detalhes = [`Produto: ${item}`, `Preço unitário: ${reais(cheio / n)}`, `Total (${n}x): ${reais(cheio)}`];
    const fechado = fecharPagamento(c, pagamento, regras, { cheio, item, t, visitante, rodada, detalhes, aReceber });
    const { forma } = fechado;
    fiado += fechado.fiado;
    for (const v of fechado.entradas) avista += v;
    receita += fechado.extra; lucro += fechado.extra;
    if (convencido) detalhes.push(`${quem(vendedor)} convenceu o cliente.`);
    detalhes.splice(3, 0, `Pagamento: ${forma}`);
    atendimento.comprou({ produto, vaga, item, forma, preco, caro, convencido, recusa, faltouUnidade, area: alvo.a.id });
    // Quanto cada funcionário viabilizou nesta venda (margem do que passou pela mão dele).
    const ganho = preco - alvo.i.cost;
    for (const [funcao, campo] of [['comprador', 'comprado'], ['repositor', 'reposto']] as const) {
      const usadas = Math.min(n, (alvo.i as any)[campo] ?? 0);
      if (usadas && ativa.get(funcao)) { gerou(c, funcao, ganho * usadas); (alvo.i as any)[campo] -= usadas; }
    }
    if (convencido) gerou(c, 'vendedor', ganho * n);
    if (depois) gerou(c, 'caixa', ganho * n);
    eventos.push({ t, produto: alvo.i.productId, msg: `✅ ${visitante} comprou ${item} por ${reais(valor)} · ${forma}`, detalhes });
  }
  if (total) eventos.push({ t, msg: `${total === 1 ? '1 visitante entrou' : `${total} visitantes entraram`}${vindos.length ? ` (${vindos.join(', ')})` : ''}.`, detalhes: feedbacks.map((f, n) => `Visitante ${n + 1}: ${f}`) });

  agendarParcelas(c, aReceber);
  // À vista entra o que foi pago; das vendas parceladas, só a entrada e o antecipado.
  const entrou = centavos(bruto - fiado + avista + recebido);
  c.companyCash = centavos(c.companyCash + entrou);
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
