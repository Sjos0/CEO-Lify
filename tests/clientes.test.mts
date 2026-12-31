import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const R: any = Object.assign({}, ...(await Promise.all(
  ['dominio/regras', ...readdirSync(new URL('../lib/operacao/', import.meta.url)).map((f) => `operacao/${f.replace('.ts', '')}`)]
    .map((p) => import(`../lib/${p}.ts`).then((m: any) => m.default ?? m)),
)));
const semente = (s = 7) => () => (s = (s * 48271) % 2147483647) / 2147483647;
const IDS = ['anel', 'brinco', 'colar', 'pulseira', 'pingente', 'tiara'];
/** Simula `levas` numa bijuteria sempre reabastecida. */
function rodar(margem = 30, levas = 1500) {
  const sorte = semente();
  const c: any = { offerId: 'bijuterias', companyCash: 0 };
  const eventos: any[] = [], avaliacoes: any[] = [], tamanhos: number[] = [];
  for (let n = 0; n < levas; n++) {
    const itens = IDS.map((id) => ({ id, productId: id, cost: 4, stock: 0, areas: { centro: { qtd: 30, alvo: 30, margem } } }));
    c.feed = []; c.avaliacoes = c.avaliacoes?.slice(0, 100);
    const antes = c.avaliacoes?.[0];
    tamanhos.push(R.simularLeva(c, itens, [], Date.parse('2026-12-30T12:00:00-03:00') + n * 20000, 1, sorte).visitantes);
    eventos.push(...c.feed);
    const corte = antes ? c.avaliacoes.indexOf(antes) : c.avaliacoes.length;
    avaliacoes.push(...c.avaliacoes.slice(0, corte));
  }
  return { eventos, avaliacoes, tamanhos };
}

test('cesta: várias unidades e vários produtos, sem exagero', () => {
  const linhas = rodar().eventos.filter((e) => e.msg.startsWith('✅')).map((e) => e.detalhes.filter((d: string) => d.startsWith('Produto: ')).map((d: string) => Number(d.slice(9).split('x')[0])));
  assert.ok(linhas.some((l) => l.length === 1 && l[0] >= 3));
  assert.ok(linhas.some((l) => l.length >= 3));
  const totais = linhas.map((l) => l.reduce((a: number, b: number) => a + b, 0));
  assert.ok(totais.reduce((a, b) => a + b, 0) / totais.length < 3.5);
  assert.ok(totais.filter((n) => n > 10).length < totais.length * 0.03);
});

test('fluxo varia: levas vazias, pequenas e grandes', () => {
  const { tamanhos } = rodar();
  for (const [de, ate] of [[0, 0], [1, 3], [5, 9], [10, 17], [18, R.MAX_POR_LEVA]]) assert.ok(tamanhos.some((n) => n >= de && n <= ate), `faltou leva de ${de} a ${ate}`);
  assert.ok(tamanhos.every((n) => n <= R.MAX_POR_LEVA));
});

test('leigo aceita um preço que o lógico recusa; premium só paga caro por 5 estrelas', () => {
  const f = (perfil: string, preco: number, q: number) => R.fatorPreco('bijuterias', { perfil, tolerancia: 1 }, preco, q);
  assert.ok(f('leigo', 70, 4) > f('logico', 70, 4));
  assert.ok(f('premium', 100, 5) > 0.8);
  assert.equal(f('premium', 100, 3.5), 0);
  assert.equal(f('logico', 100, 3.5), 0);
});

test('nenhum feedback de cliente cita margem', () => {
  for (const margem of [30, 80, 200]) {
    const { avaliacoes, eventos } = rodar(margem, 200);
    assert.ok(avaliacoes.length);
    assert.doesNotMatch(JSON.stringify([avaliacoes, eventos]), /margem/i);
  }
});

test('5 estrelas com margem de 100% ainda vende para parte dos clientes', () => {
  const sorte = semente();
  const c: any = { offerId: 'bijuterias', companyCash: 0, melhorias: {} };
  let visitas = 0, compras = 0;
  for (let n = 0; n < 500; n++) {
    const itens = [{ id: 'colar', productId: 'colar', cost: 7, qualidade: 5, stock: 0, areas: { centro: { qtd: 30, alvo: 30, margem: 100 } } }];
    c.feed = [];
    visitas += R.simularLeva(c, itens, [], n * 20000, 1, sorte).visitantes;
    compras += c.feed.filter((e: any) => e.msg.startsWith('✅')).length;
  }
  assert.ok(compras > 0 && compras < visitas / 2, `${compras}/${visitas}`);
});
