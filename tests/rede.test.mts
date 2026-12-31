process.env.TZ = 'America/Sao_Paulo';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
(globalThis as any).window = {};

const R: any = Object.assign({}, ...(await Promise.all(
  ['dominio/regras', 'dominio/rede', 'operacao/acoes-rede', 'operacao/acoes-equipe', 'operacao/acoes-loja', 'operacao/processar', 'operacao/visitantes']
    .map((p) => import(`../lib/${p}.ts`).then((m: any) => m.default ?? m)),
)));
const { setDoc, getDoc, doc, db }: any = await import('../lib/localdb.ts').then((m: any) => m.default ?? m);

const ler = async (col: string, id: string) => (await getDoc(doc(db, col, id))).data();
const loja = (id: string, offerId = 'ferragens') => setDoc(doc(db, 'companies', id), { ownerId: 'u', name: id, offerId, companyCash: 20000 });
beforeEach(async () => {
  mem.clear();
  await setDoc(doc(db, 'users', 'u'), { turns: 50, personalCash: 0, createdAt: Date.now() });
  await loja('a'); await loja('b'); await loja('r', 'roupas');
});

test('cria rede válida e mantém o nome próprio das lojas', async () => {
  const id = await R.criarRede('u', 'Parafusos', 'a', ['b']);
  assert.equal((await ler('companies', 'b')).redeId, id);
  assert.equal((await ler('companies', 'b')).name, 'b');
  assert.equal(R.nomeNaRede(await ler('redes', id), 'b'), 'Parafusos (Filial 01)');
});

test('recusa sem filial, outro ramo e loja já em rede', async () => {
  await assert.rejects(R.criarRede('u', 'x', 'a', []), /ao menos uma/);
  await assert.rejects(R.criarRede('u', 'x', 'a', ['r']), /mesmo ramo/);
  await R.criarRede('u', 'x', 'a', ['b']);
  await loja('c');
  await assert.rejects(R.criarRede('u', 'y', 'c', ['b']), /já faz parte/);
});

test('gerente: só a matriz contrata, não ocupa vaga, e dissolver não perde dados', async () => {
  await assert.rejects(R.contratar('u', 'a', 'gerenteMarketing', 2), /matriz/);
  const id = await R.criarRede('u', 'x', 'a', ['b']);
  for (const f of ['vendedor', 'caixa', 'marketing']) await R.contratar('u', 'a', f, 0);
  await R.contratar('u', 'a', 'gerenteMarketing', 2);
  const caixa = (await ler('companies', 'a')).companyCash;
  await R.dissolverRede(id);
  const a = await ler('companies', 'a');
  assert.equal(a.redeId, undefined);
  assert.equal(a.companyCash, caixa);
  assert.equal(await ler('redes', id), undefined);
  assert.equal(await ler('employees', 'a_gerenteMarketing'), undefined);
  assert.ok(await ler('employees', 'a_vendedor'));
});

test('fechar a matriz dissolve a rede', async () => {
  const id = await R.criarRede('u', 'x', 'a', ['b']);
  await R.fecharLoja('u', 'a');
  assert.equal(await ler('redes', id), undefined);
  assert.equal((await ler('companies', 'b')).redeId, undefined);
});

test('save sem rede continua processando', async () => {
  await R.processarVendas('u');
  assert.equal((await ler('companies', 'a')).redeId, undefined);
});

test('efeito respeita o teto e o ganho vai para a matriz', async () => {
  assert.deepEqual(R.bonusDaRede([{ funcao: 'gerenteMarketing', nivel: 2 }, { funcao: 'gerenteFinanceiro', nivel: 2 }]), { mkt: 0.15, fin: 0.6 });
  assert.deepEqual(R.bonusDaRede([]), { mkt: 0, fin: 0 });
  await R.criarRede('u', 'x', 'a', ['b']);
  await setDoc(doc(db, 'companies', 'b'), { ganhoRede: { mkt: 100, fin: 20 } }, { merge: true });
  await R.creditarGerentes('b', 'a');
  const a = await ler('companies', 'a');
  assert.equal(a.retorno.gerenteMarketing.valor, 100);
  assert.equal(a.retorno.gerenteFinanceiro.valor, 20);
  assert.equal((await ler('companies', 'b')).ganhoRede, undefined);
});
