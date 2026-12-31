import { test } from 'node:test';
import assert from 'node:assert/strict';

const imp = (p: string) => import(p).then((m: any) => m.default ?? m);
const R: any = await imp('../lib/dominio/regras.ts');
const L: any = await imp('../lib/operacao/leva.ts');
const { CATALOGO }: any = await imp('../lib/produtos.ts');
const p = CATALOGO.ferragens.find((x: any) => x.estrelas <= 4);
const base = { id: 'i', companyId: 'c', ownerId: 'u', productId: p.id, areas: {} };
const comprar = (i: any, n: number, nivel: number) => Object.assign(i, R.misturarCompra(i, p, n, nivel), { stock: i.stock + n });
const doisLotes = () => comprar(comprar({ ...base, cost: p.custo, stock: 0 }, 3, 0), 5, 1);

test('duas qualidades viram dois lotes, sem média', () => {
  const i = doisLotes();
  assert.equal(R.rotuloQualidade(R.lotesDe(i, p.estrelas)), R.rotuloQualidade([{ q: p.estrelas }, { q: p.estrelas + 1 }]));
  assert.equal(i.cost, p.custo);
  assert.deepEqual(i.lotes.map((l: any) => l.n), [3, 5]);
});

test('expor leva a menor qualidade e devolver sai do estoque pelo custo do lote', () => {
  const i = { ...doisLotes(), stock: 6, areas: { centro: { qtd: 2, alvo: 2, margem: 0 } } };
  const s = R.separarLotes(i, p.estrelas);
  assert.deepEqual(s.loja.map((l: any) => [l.q, l.n]), [[p.estrelas, 2]]);
  const d = R.devolucao(i, 2);
  assert.deepEqual(d.tiradas.map((l: any) => l.n), [1, 1]);
  assert.equal(d.volta, R.centavos((p.custo + R.custoCompra(p, 1)) * 0.6));
});

test('vendas consomem o lote antigo primeiro e a exibição passa para o novo', () => {
  const i = { ...doisLotes(), stock: 0, areas: { centro: { qtd: 8, alvo: 8, margem: 0 } } };
  const c: any = { offerId: 'ferragens', companyCash: 0, lastSaleAt: 0 };
  let semente = 1;
  const sorte = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
  for (let t = 0; t < 2000 && i.lotes; t++) L.simularLeva(c, [i], [], 43_200_000 + t * 20_000, 1, sorte);
  assert.equal(i.lotes, undefined);
  assert.equal(i.qualidade, p.estrelas + 1);
  assert.equal(i.cost, R.custoCompra(p, 1));
});

test('save com média vira o nível mais próximo sem perder unidades', () => {
  const i = R.normalizar({ ...base, cost: 7, stock: 10, qualidade: p.estrelas + 0.2 }, 'i');
  assert.equal(i.qualidade, p.estrelas);
  assert.equal(i.stock, 10);
  assert.equal(i.cost, 7);
  assert.equal(R.nivelQualidade({}, p, i), 1);
});
