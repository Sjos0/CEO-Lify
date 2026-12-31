import { test } from 'node:test';
import assert from 'node:assert/strict';

const L: any = await import('../lib/loja3d/atores.ts').then((m: any) => m.default ?? m);
const rodar = (c: any, s: number, ver?: () => void) => { for (let i = 0; i < s * 20; i++) { L.passo(c, 0.05, () => 0.5); ver?.(); } };
const vend = (c: any) => c.atores.find((a: any) => a.funcao === 'vendedor');
const venda = (convenceu: boolean) => [{ t: 1, msg: '✅ Ana comprou anel', detalhes: convenceu ? ['Bia convenceu o cliente.'] : [] }, { t: 1, msg: '1 visitante entrou.' }];

test('cada funcionário só aparece contratado', () => {
  const c = L.novaCena();
  L.equipe(c, ['caixa']);
  assert.deepEqual(c.atores.map((a: any) => a.funcao), ['caixa']);
  L.equipe(c, []);
  assert.equal(c.atores.length, 0);
});

test('operador de caixa fica no balcão enquanto atende', () => {
  const c = L.novaCena();
  c.pausaAgua = 1e9;
  L.equipe(c, ['caixa']);
  L.eventos(c, venda(false), () => 0.5);
  let atendeu = false;
  rodar(c, 40, () => {
    assert.deepEqual(c.atores[0].pos, L.BASE.caixa);
    atendeu ||= c.atores.some((a: any) => a.noBalcao);
  });
  assert.ok(atendeu);
});

test('venda do vendedor: fica na área, vai à vitrine e volta em pé', () => {
  const c = L.novaCena();
  c.pausaAgua = 1e9;
  L.equipe(c, ['vendedor']);
  L.eventos(c, venda(true), () => 0.5);
  let menorZ = 99;
  rodar(c, 60, () => { menorZ = Math.min(menorZ, vend(c).pos[1]); });
  assert.ok(menorZ < 1.3);
  assert.ok(!L.sentado(vend(c)));
  assert.deepEqual(vend(c).pos, L.BASE.vendedor);
});

test('bebedouro: um por vez, todos voltam', () => {
  const c = L.novaCena();
  L.equipe(c, ['vendedor', 'repositor', 'comprador', 'caixa']);
  L.eventos(c, [{ t: 1, msg: '3 visitantes entraram.' }], () => 0.5);
  let goles = 0;
  rodar(c, 300, () => {
    const n = c.atores.filter((a: any) => a.bebendo).length;
    assert.ok(n <= 1);
    goles += n;
  });
  assert.ok(goles > 0);
  assert.equal(c.atores.filter((a: any) => !a.funcao).length, 0);
});

for (const [funcao, msg] of [['repositor', 'Repositor repôs anéis'], ['comprador', 'Comprador comprou anéis']]) {
  test(`${funcao}: sai da sala da equipe, faz o serviço e volta a sentar`, () => {
    const c = L.novaCena();
    c.pausaAgua = 1e9;
    L.equipe(c, [funcao]);
    const a = () => c.atores.find((x: any) => x.funcao === funcao);
    assert.ok(L.sentado(a()));
    L.eventos(c, [{ t: 1, msg }], () => 0.5);
    let carregou = false;
    rodar(c, 90, () => { carregou ||= a().carga; });
    assert.ok(carregou && !a().carga);
    assert.ok(L.sentado(a()));
  });
}
