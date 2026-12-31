import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
(globalThis as any).window = {};

const imp = (p: string) => import(p).then((m: any) => m.default ?? m);
const A: any = await imp('../lib/operacao/acoes-estoque.ts');
const { setDoc, getDoc, doc, db }: any = await imp('../lib/localdb.ts');
const { CATALOGO }: any = await imp('../lib/produtos.ts');
const p = CATALOGO.ferragens[0];
const ler = async (col: string, id: string) => (await getDoc(doc(db, col, id))).data();
const item = () => ({ id: `c_${p.id}`, companyId: 'c', ownerId: 'u', productId: p.id, cost: 10, stock: 20, comprado: 20, qualidade: 4, areas: { centro: { qtd: 5, alvo: 5, margem: 20 } } });
beforeEach(async () => {
  mem.clear();
  await setDoc(doc(db, 'users', 'u'), { turns: 50 });
  // Save antigo: sem aprendizado, feed, fluxo ou melhorias registradas além da informada.
  await setDoc(doc(db, 'companies', 'c'), { ownerId: 'u', offerId: 'ferragens', companyCash: 100, melhorias: { [p.id]: 1 } });
  await setDoc(doc(db, 'inventory', `c_${p.id}`), item());
});

test('credita 60% do custo sem mexer em mostruário, custo e qualidade', async () => {
  await A.devolver('u', 'c', p, 10, [item()]);
  const c = await ler('companies', 'c');
  const i = await ler('inventory', `c_${p.id}`);
  assert.equal(c.companyCash, 160);
  assert.equal(i.stock, 10);
  assert.equal(i.comprado, 10);
  assert.equal(i.cost, 10);
  assert.equal(i.qualidade, 4);
  assert.deepEqual(i.areas, item().areas);
  assert.deepEqual(c.melhorias, { [p.id]: 1 });
  assert.ok(c.aprendizado.comprador.produtos[p.id] < 0);
  assert.match(c.feed[0].msg, /Devolveu 10x/);
});

test('não devolve mais que o estoque', async () => {
  await assert.rejects(A.devolver('u', 'c', p, 21, [item()]), /Só há 20/);
  assert.equal((await ler('companies', 'c')).companyCash, 100);
});

test('devolver tudo mantém o item; recomprar libera o Comprador', async () => {
  await A.devolver('u', 'c', p, 20, [item()]);
  const vazio = await ler('inventory', `c_${p.id}`);
  assert.equal(vazio.stock, 0);
  await A.comprar('u', 'c', p, 1, [{ ...vazio, id: `c_${p.id}` }]);
  assert.equal((await ler('companies', 'c')).aprendizado.comprador.produtos[p.id], undefined);
});
