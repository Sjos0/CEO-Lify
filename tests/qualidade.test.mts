process.env.TZ = 'America/Sao_Paulo';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
(globalThis as any).window = {};

const imp = (p: string) => import(p).then((m: any) => m.default ?? m);
const R: any = await imp('../lib/dominio/regras.ts');
const { CATALOGO }: any = await imp('../lib/produtos.ts');
const A: any = await imp('../lib/aprendizado.ts');
const L: any = await imp('../lib/operacao/leva.ts');
const Q: any = await imp('../lib/operacao/acoes-estoque.ts');
const { db }: any = await imp('../lib/localdb.ts');
const p = CATALOGO.bijuterias.find((x: any) => x.id === 'presilha'); // custo 2, 3 estrelas
const item = (extra = {}) => ({ id: 'i', productId: p.id, cost: 2, stock: 10, areas: {}, ...extra });

test('níveis sobem qualidade e custo até 5 estrelas, cada vez mais caros', () => {
  assert.equal(R.maxNiveis(p), 2);
  assert.equal(R.qualidadeNivel(p, 2), 5);
  assert.equal(R.custoCompra(p, 1), 2.8);
  assert.equal(R.custoMelhoria(p, 1), 400);
  assert.equal(R.custoMelhoria(p, 2), 1200);
});

test('desbloquear não reescreve o estoque; a compra seguinte vira outro lote', () => {
  const novo = R.misturarCompra(item(), p, 10, 1);
  assert.deepEqual(novo.lotes.map((l: any) => [l.q, l.c, l.n]), [[p.estrelas, 2, 10], [p.estrelas + 1, R.custoCompra(p, 1), 10]]);
  assert.equal(novo.cost, 2);
  assert.deepEqual(R.misturarCompra(item(), p, 10, 0), { cost: 2, lotes: undefined });
});

test('migração: premium antigo vira nível, o resto começa na base', () => {
  assert.equal(R.nivelQualidade({}, p), 0);
  assert.equal(R.nivelQualidade({}, p, item()), 0);
  assert.equal(R.nivelQualidade({}, p, item({ qualidade: 2 })), 0);
  assert.equal(R.nivelQualidade({}, p, item({ qualidade: 3.4 })), 1);
  assert.equal(R.nivelQualidade({}, p, item({ qualidade: 4 })), 1);
  assert.equal(R.nivelQualidade({ melhorias: { presilha: 2 } }, p, item()), 2);
  assert.equal(R.nivelQualidade({ melhorias: { presilha: NaN } }, p, item()), 0);
});

test('o Comprador repõe na qualidade desbloqueada e ignora o fornecedor antigo', () => {
  const c: any = { offerId: 'bijuterias', companyCash: 20000, melhorias: { presilha: 1 }, funcoes: { comprador: { estrategia: 'escolhidos', produtos: [p.id], fornecedor: 'economico' } } };
  const itens: any[] = [];
  L.simularLeva(c, itens, [{ funcao: 'comprador', nivel: 0 }], Date.now(), 1, () => 0.5);
  assert.equal(itens[0].cost, 2.8);
  assert.equal(itens[0].qualidade, 4);
});

test('desbloqueio debita o caixa; sem caixa não desbloqueia', async () => {
  const { doc, setDoc, getDoc }: any = await imp('../lib/localdb.ts');
  await setDoc(doc(db, 'users', 'u'), { turns: 50 });
  await setDoc(doc(db, 'companies', 'c'), { name: 'L', ownerId: 'u', offerId: 'bijuterias', companyCash: 500 });
  await Q.melhorarQualidade('u', 'c', p, []);
  const loja = () => getDoc(doc(db, 'companies', 'c')).then((d: any) => d.data());
  assert.equal((await loja()).companyCash, 100);
  assert.equal((await loja()).melhorias.presilha, 1);
  await assert.rejects(Q.melhorarQualidade('u', 'c', p, []), /insuficiente/);
  assert.equal((await loja()).melhorias.presilha, 1);
});

test('resumo continua apontando a qualidade criticada', () => {
  const c: any = {};
  let fechado;
  for (let n = 0; n < 100; n++) fechado = A.registrar(c, { comprou: n >= 10, produto: p.id, ...(n < 10 && { motivo: 'qualidade', critica: 'qualidade' }) });
  assert.ok(A.resumir(fechado, (id: string) => id, (id: string) => id).includes('Qualidade criticada: presilha (10)'));
});
