// Visitantes: quantos chegam, o que olham e se ficam interessados. A ordem dos sorteios é parte do comportamento.
import { CATALOGO, type Loja, type Produto } from '@/lib/produtos';
import type { Item, Empresa, Funcionario } from '@/lib/dominio/tipos';
import { POR_DOIS_MIN, BASE_VISITAS, CAMPANHAS, AREAS } from '@/lib/dominio/constantes';
import { chanceDeCompra, nivelDe, ativos } from '@/lib/dominio/regras';

/** Sorteio de chegadas: a média se mantém, mas o número varia. */
function chegadas(media: number, sorte: () => number) {
  const limite = Math.exp(-media);
  let n = 0;
  for (let p = sorte(); p > limite; p *= sorte()) n++;
  return n;
}

/** Quantos visitantes entram nesta leva e quantos vieram de cada campanha. */
export function sortearChegadas(c: Empresa, t: number, rodada: number, sorte: () => number, mkt = 0) {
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
  let total = 0;
  const vindos: string[] = [];
  for (const o of origens) {
    const n = chegadas((o.media * agito * (1 + mkt)) / POR_DOIS_MIN, sorte);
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
export function avaliarInteresse(loja: Loja, margem: number, produto: Produto, vendedor: Funcionario | undefined, { prazo, atracao }: { prazo: boolean; atracao: number }, sorte: () => number) {
  let convencido = false;
  if (sorte() >= chanceDeCompra(loja, margem, produto.estrelas) * (prazo ? atracao : 1)) {
    convencido = !!vendedor && sorte() < nivelDe(vendedor).convence;
    if (!convencido) return { interessado: false, convencido };
  }
  return { interessado: true, convencido };
}
