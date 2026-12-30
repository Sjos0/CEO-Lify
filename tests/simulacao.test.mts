// Teste de caracterização: congela o resultado atual da simulação, inclusive a ordem dos sorteios.
// Para regravar a referência (só quando a mudança de comportamento for intencional):
//   ATUALIZAR_REFERENCIA=1 npm test
process.env.TZ = 'America/Sao_Paulo'; // o movimento varia com a hora local
import { readdirSync } from 'node:fs';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
(globalThis as any).window = {};

const imp = (p: string) => import(p).then((m: any) => m.default ?? m);
// Junta os módulos que os testes usam.
const R: any = Object.assign({}, ...(await Promise.all(
  ['dominio/constantes', 'dominio/regras', ...readdirSync(new URL('../lib/operacao/', import.meta.url)).map((f) => `operacao/${f.replace('.ts', '')}`)]
    .map((p) => import(`../lib/${p}.ts`).then((m: any) => m.default ?? m)),
)));
const { db, doc, setDoc }: any = await imp('../lib/localdb.ts');
const { CATALOGO }: any = await imp('../lib/produtos.ts');

const INICIO = new Date('2026-12-30T12:00:00-03:00').getTime();
const HORA = 3_600_000;
let agora = INICIO;
let semente = 1;
let sorteios = 0;
const sorte = () => { sorteios++; return (semente = (semente * 48271) % 2147483647) / 2147483647; };
Date.now = () => agora;
Math.random = sorte;

beforeEach(() => { mem.clear(); agora = INICIO; semente = 7; sorteios = 0; });

const copia = (v: unknown) => JSON.parse(JSON.stringify(v));
const banco = () => JSON.parse(mem.get('ceolify-db')!);

const itensBase = (stock: number, qtd: number, margem = 20) => CATALOGO.ferragens.slice(0, 8).map((p: any, n: number) => ({
  id: `c_${p.id}`, companyId: 'c', ownerId: 'local', productId: p.id, cost: p.custo, stock,
  areas: { [['vitrine', 'frente', 'centro', 'fundos'][n % 4]]: { qtd, alvo: qtd, margem } },
}));
const pessoa = (funcao: string, nivel = 2) => ({ funcao, nivel, nome: funcao, companyId: 'c', ownerId: 'local' });
const lojaBase = (extra: object = {}) => ({ name: 'Loja', ownerId: 'local', offerId: 'ferragens', imovelId: 'padrao', companyCash: 60000, nivelEquipe: 2, ...extra });

interface Cenario { loja?: object; equipe?: any[]; itens?: any[]; levas: number; passo?: number; rodadaCada?: number; repor?: number; emDia?: boolean }

/** Roda levas seguidas e guarda o que cada uma produziu e quantos sorteios consumiu. */
function simular({ loja = {}, equipe = [], itens = itensBase(200, 20), levas, passo = 20_000, rodadaCada = levas, repor, emDia = true }: Cenario) {
  const c: any = lojaBase(loja);
  const trilha: any[] = [];
  for (let n = 0; n < levas; n++) {
    const t = INICIO + n * passo;
    const rodada = 1 + Math.floor(n / rodadaCada);
    if (repor) for (const i of itens) for (const v of Object.values(i.areas) as any[]) v.qtd = repor;
    // Contas em dia: com conta vencida a equipe para e o cenário deixaria de exercitá-la.
    if (emDia) c.contas = (c.contas ?? []).filter((x: any) => x.vence >= rodada);
    const antes = sorteios;
    const resultado = R.simularLeva(c, itens, equipe, t, rodada, sorte);
    trilha.push(copia({ n, sorteios: sorteios - antes, resultado, eventos: (c.feed ?? []).filter((e: any) => e.t >= t), avaliacoes: (c.avaliacoes ?? []).filter((a: any) => a.t === t) }));
  }
  return copia({ loja: c, itens, equipe, trilha });
}

/** Compara com o arquivo gravado; qualquer diferença de valor, ordem ou evento falha. */
function conferir(nome: string, obtido: unknown) {
  const arquivo = new URL(`./referencia/${nome}.json`, import.meta.url);
  const texto = JSON.stringify(obtido, null, 1) + '\n';
  if (process.env.ATUALIZAR_REFERENCIA) {
    mkdirSync(new URL('./referencia/', import.meta.url), { recursive: true });
    writeFileSync(arquivo, texto);
    return;
  }
  assert.ok(existsSync(arquivo), `Referência ausente: ${nome}`);
  const esperado = readFileSync(arquivo, 'utf8');
  if (texto === esperado) return;
  const a = texto.split('\n'), b = esperado.split('\n');
  const i = a.findIndex((l, n) => l !== b[n]);
  assert.fail(`${nome} mudou na linha ${i + 1}: esperado "${b[i]?.trim()}", obtido "${a[i]?.trim()}"`);
}

/** Garante que o cenário realmente passou pelo que diz cobrir. */
const passou = (obtido: unknown, ...trechos: string[]) => {
  const texto = JSON.stringify(obtido);
  for (const t of trechos) assert.ok(texto.includes(t), `o cenário não gerou "${t}"`);
};

test('referência: leva comum, com e sem venda', () => {
  const r = simular({ levas: 90, repor: 20 });
  passou(r, '✅', 'Não teve interesse');
  conferir('comum', r);
});

test('referência: loja vazia', () => {
  const r = simular({ itens: [], levas: 30 });
  passou(r, 'Não encontrou produtos.');
  conferir('vazia', r);
});

test('referência: pagamentos à vista, taxas e desconto', () => {
  const r = simular({ loja: { prazo: { descontoPix: 5, taxaDebito: 10, taxaCredito: 20 } }, levas: 200, repor: 20 });
  passou(r, 'Pagamento: Dinheiro', 'Pagamento: Pix', 'Pagamento: Débito', 'Pagamento: Crédito à vista', 'Desconto no Pix', 'Taxa da maquininha');
  conferir('a-vista', r);
});

for (const [nome, antecipar] of [['cartao', false], ['cartao-antecipado', true]] as const) {
  test(`referência: ${nome} parcelado`, () => {
    const r = simular({ loja: { aPrazo: true, prazo: { boleto: false, parcelas: 3, antecipar } }, equipe: [pessoa('caixa')], levas: 200, rodadaCada: 50, repor: 20 });
    passou(r, 'Cartão de crédito 3x', antecipar ? 'Antecipado:' : 'Recebido R$');
    conferir(nome, r);
  });
}

test('referência: crediário / boleto, com calote, atraso e recusas', () => {
  const r = simular({
    loja: { aPrazo: true, prazo: { parcCartao: false, parcelas: 4, analise: 'todos', entrada: 10, juros: 3, minima: 5, limite: 90 } },
    equipe: [pessoa('caixa')], levas: 600, rodadaCada: 75, repor: 20,
  });
  passou(r, 'Crediário / boleto', 'Entrada:', 'Acréscimo de', 'Calote', 'Atraso');
  conferir('boleto', r);
});

test('referência: análise rigorosa e teto de prazo', () => {
  const r = simular({ loja: { aPrazo: true, prazo: { parcelas: 6, limite: 10 } }, equipe: [pessoa('caixa')], levas: 250, repor: 20 });
  passou(r, 'teto de 10%', 'crédito não aprovado', 'cancelou');
  conferir('recusas', r);
});

test('referência: comprador, repositor, vendedor e salário por retorno', () => {
  const r = simular({ loja: { retorno: { vendedor: { promovido: true, ruins: 1 }, comprador: { bons: 1, valor: 99999 } }, rodadaRetorno: 0 }, equipe: [pessoa('comprador'), pessoa('repositor'), pessoa('vendedor')], itens: itensBase(5, 8), levas: 500, passo: 60_000, rodadaCada: 100 });
  passou(r, 'Comprador comprador comprou', 'Repositor repositor repôs', 'convenceu o cliente', 'Reduzido automaticamente', 'Aumento: retorno consistente');
  conferir('equipe', r);
});

test('referência: conta vencida para a equipe', () => {
  const r = simular({ equipe: [pessoa('comprador'), pessoa('repositor')], itens: itensBase(5, 8), levas: 40, passo: 60_000, rodadaCada: 10, emDia: false });
  passou(r, 'Serviço de energia');
  conferir('parada', r);
});

test('referência: publicidade e lote de 100 avaliações', () => {
  const r = simular({
    loja: { contratos: [{ id: 'radio', inicio: 1, prazo: 5 }, { id: 'website', inicio: 1, prazo: 5 }] },
    equipe: [pessoa('comprador', 0), pessoa('repositor', 1)], levas: 400, rodadaCada: 200,
  });
  passou(r, 'por Anúncio em rádio', 'por Website', 'Resumo de 100 avaliações', 'Entregue a: Comprador e Repositor');
  conferir('lote', r);
});

async function semear(loja: object, equipe: any[], itens: any[]) {
  await setDoc(doc(db, 'users', 'local'), { turns: 50, personalCash: 0, createdAt: INICIO, lastTurnUpdate: INICIO });
  await setDoc(doc(db, 'companies', 'c'), lojaBase(loja));
  for (const e of equipe) await setDoc(doc(db, 'employees', `c_${e.funcao}`), e);
  for (const { id, ...i } of itens) await setDoc(doc(db, 'inventory', id), i);
}

test('referência: assistentes financeiro e de marketing', async () => {
  await semear({ funcoes: { marketing: { campanhas: ['carro', 'panfletagem'], prazo: 2 } } }, [pessoa('financeiro'), pessoa('marketing')], []);
  const passos: any[] = [];
  for (const [dias, acao] of [[0, 'cuidarPublicidade'], [0, 'pagarTudo'], [1, 'cuidarPublicidade'], [1, 'pagarTudo'], [2, 'pagarTudo']] as const) {
    agora = INICIO + dias * 24 * HORA;
    await R[acao]('local', 'c');
    passos.push({ dias, acao, banco: banco() });
  }
  passou(passos, 'carror1_', 'Carro de som (parcela 1 de 2)');
  conferir('assistentes', passos);
});

test('referência: ausência longa em processarVendas', async () => {
  await semear({ lastSaleAt: INICIO, aPrazo: true, prazo: { parcelas: 2 } }, [pessoa('comprador'), pessoa('repositor'), pessoa('vendedor'), pessoa('caixa')], itensBase(100, 20));
  agora = INICIO + 30 * HORA;
  await R.processarVendas('local');
  const depois = banco();
  passou(depois, 'Enquanto você esteve fora', 'últimas 24h');
  const usados = sorteios;
  await R.processarVendas('local'); // reabrir no mesmo instante não muda nada
  assert.deepEqual(banco(), depois);
  assert.equal(sorteios, usados);
  conferir('ausencia', { sorteios: usados, banco: depois });
});
