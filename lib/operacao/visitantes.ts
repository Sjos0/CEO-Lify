// Visitantes: quantos chegam, o que olham e se ficam interessados. A ordem dos sorteios é parte do comportamento.
import { CATALOGO, type Loja, type Produto } from '@/lib/produtos';
import type { Item, Empresa, Funcionario } from '@/lib/dominio/tipos';
import { POR_DOIS_MIN, BASE_VISITAS, CAMPANHAS, AREAS } from '@/lib/dominio/constantes';
import { nivelDe, ativos, naLoja, margemPercebida } from '@/lib/dominio/regras';
import { MARGEM_SUGERIDA } from '@/lib/produtos';
import { chanceDoCliente, type Cliente } from '@/lib/operacao/clientes';

/** Sorteio de chegadas: a média se mantém, mas o número varia. */
function chegadas(media: number, sorte: () => number) {
  const limite = Math.exp(-media);
  let n = 0;
  for (let p = sorte(); p > limite; p *= sorte()) n++;
  return n;
}

export const MAX_POR_LEVA = 25;

/** Quanto a loja atrai: reputação, variedade, estoque exposto, preço percebido e fim de semana. */
export function atratividade(c: Empresa, itens: Item[], t: number) {
  const notas = c.avaliacoes ?? [];
  const reputacao = notas.length < 10 ? 1 : 0.8 + (0.6 * notas.filter((a) => a.comprou).length) / notas.length;
  const loja = c.offerId as Loja;
  const expostos = itens.filter((i) => naLoja(i) > 0);
  const unidades = expostos.reduce((a, i) => a + naLoja(i), 0);
  const mostruario = unidades ? 0.7 + Math.min(expostos.length, 10) / 20 + Math.min(unidades, 80) / 400 : 0.4;
  const [min, max] = MARGEM_SUGERIDA[loja];
  const media = expostos.reduce((a, i) => {
    const p = CATALOGO[loja].find((x) => x.id === i.productId);
    const margem = Object.values(i.areas).find((v) => v!.qtd > 0)!.margem;
    return a + (p ? margemPercebida(i, p, margem) : margem);
  }, 0) / (expostos.length || 1);
  const preco = expostos.length ? Math.min(1.2, Math.max(0.5, 1.1 - Math.max(0, media - min) / (2 * max))) : 1;
  const dia = [0, 6].includes(new Date(t).getDay()) ? 1.25 : 1;
  return reputacao * mostruario * preco * dia;
}

/** Humor da rua: quase sempre calmo, às vezes movimentado, raramente lotado. */
function onda(sorte: () => number) {
  const r = sorte();
  return r < 0.75 ? 0.65 : r < 0.94 ? 1.5 : 4.5 + sorte() * 6;
}

/** Quantos visitantes entram nesta leva e quantos vieram de cada campanha. */
export function sortearChegadas(c: Empresa, t: number, rodada: number, sorte: () => number, mkt = 0, itens: Item[] = []) {
  const loja = c.offerId as Loja;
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
  const movimento = atratividade(c, itens, t) * onda(sorte);
  let total = 0;
  const vindos: string[] = [];
  for (const o of origens) {
    const n = Math.min(chegadas((o.media * agito * movimento * (1 + mkt)) / POR_DOIS_MIN, sorte), MAX_POR_LEVA - total);
    total += n;
    if (n && o.nome) vindos.push(`${n} por ${o.nome}`);
  }
  return { total, vindos };
}

/** O produto exposto que o visitante avalia; áreas com mais peso chamam mais atenção. */
export function escolherProduto(loja: Loja, itens: Item[], sorte: () => number) {
  const vagas = itens.flatMap((i) => AREAS.filter((a) => (i.areas[a.id]?.qtd ?? 0) > 0).map((a) => ({ i, a })));
  let dado = sorte() * vagas.reduce((s, x) => s + x.a.peso, 0);
  const alvo = vagas.find((x) => (dado -= x.a.peso) < 0);
  const vaga = alvo && alvo.i.areas[alvo.a.id]!;
  const produto = alvo && CATALOGO[loja]?.find((p) => p.id === alvo.i.productId);
  return alvo && vaga && produto ? { alvo, vaga, produto } : undefined;
}

/** Interesse inicial; quem recusa ainda pode ser convencido pelo vendedor. */
export function avaliarInteresse(loja: Loja, cli: Cliente, percebida: number, produto: Produto, vendedor: Funcionario | undefined, { prazo, atracao }: { prazo: boolean; atracao: number }, sorte: () => number) {
  let convencido = false;
  if (sorte() >= chanceDoCliente(loja, cli, percebida, produto.estrelas) * (prazo ? atracao : 1)) {
    convencido = !!vendedor && sorte() < nivelDe(vendedor).convence;
    if (!convencido) return { interessado: false, convencido };
  }
  return { interessado: true, convencido };
}
