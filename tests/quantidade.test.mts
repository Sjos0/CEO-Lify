import { test } from 'node:test';
import assert from 'node:assert/strict';

const imp = (p: string) => import(p).then((m: any) => m.default ?? m);
const R: any = await imp('../lib/dominio/regras.ts');
const loja = {};
const cheio = [{ stock: 150, areas: {} }];
const quase = [{ stock: 147, areas: {} }];

test('estoque cheio ou acima do limite não deixa comprar', () => {
  assert.equal(R.livreNoEstoque(loja, cheio), 0);
  assert.equal(R.livreNoEstoque(loja, [{ stock: 200, areas: {} }]), 0);
  assert.equal(R.limitarQtd(10, 0), 0);
});

test('espaço parcial trava no máximo, sem zerar', () => {
  const livre = R.livreNoEstoque(loja, quase);
  assert.equal(R.limitarQtd(10, livre), 3);
  assert.equal(R.limitarQtd(3 + 1, livre), 3);
});

test('a quantidade não depende do fornecedor', () => {
  // O limite vem só do espaço: com folga, 10 + 1 é 11 com qualquer fornecedor.
  assert.equal(R.limitarQtd(10 + 1, R.livreNoEstoque(loja, [])), 11);
});

test('área: limita pelo estoque do produto e pelo espaço da área', () => {
  const i = { stock: 500, areas: { centro: { qtd: 2, alvo: 2, margem: 0 } } };
  const max = R.maxNaArea(loja, [i], i, 'centro');
  assert.equal(max, R.capArea(loja, 'centro'));
  assert.equal(R.maxNaArea(loja, [i], { stock: 1, areas: {} }, 'centro'), 1);
});
