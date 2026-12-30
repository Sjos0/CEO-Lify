process.env.TZ = 'America/Sao_Paulo';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const imp = (p: string) => import(p).then((m: any) => m.default ?? m);
const R: any = await imp('../lib/dominio/regras.ts');
const { CATALOGO }: any = await imp('../lib/produtos.ts');
const p = CATALOGO.ferragens.find((x: any) => x.id === 'parafuso'); // custo 8, 4.3 estrelas
const item = (extra = {}) => ({ id: 'i', productId: p.id, cost: 8, stock: 10, areas: {}, ...extra });

test('premium sobe qualidade e custo médio; econômico dilui', () => {
  assert.deepEqual(R.misturarCompra(item(), p, 10, 'premium'), { cost: 9.6, qualidade: 4.65 });
  const barato = R.misturarCompra(item(), p, 10, 'economico');
  assert.equal(barato.cost, 7);
  assert.ok(barato.qualidade < p.estrelas);
});

test('save antigo com compra padrão não muda', () => {
  assert.deepEqual(R.misturarCompra(item(), p, 10, 'padrao'), { cost: 8 });
  assert.equal(R.margemPercebida(item(), p, 23), 23);
  assert.equal(R.qualidadeDe(item(), p), 4.3);
});

test('premium não domina e econômico continua viável', () => {
  // Lucro esperado por visitante na melhor margem de cada fornecedor.
  const melhor = (f: string) => {
    const i = item({ ...R.misturarCompra(undefined, p, 10, f) });
    return Math.max(...Array.from({ length: 81 }, (_, m) => R.chanceDeCompra('ferragens', R.margemPercebida(i, p, m), R.qualidadeDe(i, p)) * (i.cost * m) / 100));
  };
  const padrao = melhor('padrao');
  assert.ok(melhor('premium') <= padrao * 1.02);
  assert.ok(melhor('economico') >= padrao * 0.8);
});

const A: any = await imp('../lib/aprendizado.ts');
const lote = (fornecedor: string) => {
  const c: any = { funcoes: { comprador: { fornecedor } } };
  let fechado;
  for (let n = 0; n < 100; n++)
    fechado = A.registrar(c, { comprou: n >= 10, produto: p.id, ...(n < 10 && { motivo: 'qualidade', critica: 'qualidade' }) });
  A.aprender(c, fechado, new Map([['comprador', { nivel: 0 }], ['repositor', { nivel: 0 }]]), () => 0.5);
  return { c, fechado };
};

test('críticas de qualidade sobem o fornecedor só no modo misto', () => {
  assert.equal(lote('misto').c.aprendizado.comprador.fornecedor[p.id], 'premium');
  assert.equal(lote('padrao').c.aprendizado.comprador.fornecedor, undefined);
});

test('resumo mostra a qualidade criticada em linha própria', () => {
  const linhas = A.resumir(lote('misto').fechado, (id: string) => id, (id: string) => id);
  assert.ok(linhas.includes('Qualidade criticada: parafuso (10)'));
});

test('Comprador misto compra no fornecedor aprendido', async () => {
  const L: any = await imp('../lib/operacao/leva.ts');
  const c: any = { offerId: 'ferragens', companyCash: 20000, funcoes: { comprador: { estrategia: 'escolhidos', produtos: [p.id], fornecedor: 'misto' } }, aprendizado: { comprador: { produtos: {}, fornecedor: { [p.id]: 'premium' } } } };
  const itens: any[] = [];
  L.simularLeva(c, itens, [{ funcao: 'comprador', nivel: 0 }], Date.now(), 1, () => 0.5);
  assert.equal(itens[0].cost, 11.2);
  assert.equal(itens[0].qualidade, 5);
});
