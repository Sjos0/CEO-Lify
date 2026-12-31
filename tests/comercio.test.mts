process.env.TZ = 'America/Sao_Paulo'; // o movimento varia com a hora local
import { readdirSync } from 'node:fs';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
(globalThis as any).window = {};

// Junta os módulos que os testes usam.
const R: any = Object.assign({}, ...(await Promise.all(
  ['dominio/constantes', 'dominio/regras', ...readdirSync(new URL('../lib/operacao/', import.meta.url)).map((f) => `operacao/${f.replace('.ts', '')}`)]
    .map((p) => import(`../lib/${p}.ts`).then((m: any) => m.default ?? m)),
)));
const { setDoc, getDoc, doc, db }: any = await import("../lib/localdb.ts").then((m: any) => m.default ?? m);
const { CATALOGO }: any = await import("../lib/produtos.ts").then((m: any) => m.default ?? m);

const loja = async () => (await getDoc(doc(db, 'companies', 'c'))).data();
beforeEach(async () => {
  mem.clear();
  await setDoc(doc(db, 'users', 'u'), { turns: 50, personalCash: 0, createdAt: Date.now() });
  await setDoc(doc(db, 'companies', 'c'), { ownerId: 'u', offerId: 'ferragens', imovelId: 'padrao', companyCash: 20000 });
});

test('contratar paga o primeiro salário e gera contas; pagar não duplica', async () => {
  await R.contratar('u', 'c', 'vendedor', 2);
  let c = await loja();
  assert.equal(c.companyCash, 19285); // entra como jovem aprendiz (R$ 715)
  assert.equal(c.contas.filter((x: any) => x.vence === 2).reduce((a: number, x: any) => a + x.valor, 0), 1015);
  for (const x of c.contas.filter((x: any) => x.vence === 2)) await R.pagarConta('c', x.id);
  c = await loja();
  R.gerarContas(c, [{ funcao: 'vendedor', nivel: 2 }], 1);
  assert.equal(c.companyCash, 18270);
  assert.equal(c.contas.filter((x: any) => x.vence === 2).length, 0);
});

test('conta vencida para a equipe e não acumula salário', () => {
  const c: any = { offerId: 'ferragens', companyCash: 0 };
  const e = [{ funcao: 'vendedor', nivel: 0 }];
  R.gerarContas(c, e, 1);
  R.gerarContas(c, e, 10);
  assert.ok(c.contas.filter((x: any) => x.id.startsWith('sal_')).length <= 3);
});

test('serviço cobra sinal, parcelas e multa', async () => {
  await R.contratarServico('u', 'c', 'panfletagem', 3);
  assert.equal((await loja()).companyCash, 19500);
  await R.cancelarServico('u', 'c', 'panfletagem');
  const c = await loja();
  assert.equal(c.companyCash, 19200);
  assert.ok(!c.contas.some((x: any) => x.id.startsWith('panfletagem')));
});

test('save antigo: dívida vira conta', () => {
  const c: any = { divida: 500 };
  R.gerarContas(c, [], 3);
  assert.ok(c.contas.some((x: any) => x.id === 'divida' && x.valor === 500));
});

/** Uma rodada inteira (720 levas) de ferragens, pagando as contas em dia. */
function rodada(nivel: number, campanha?: string) {
  let s = 7;
  const sorte = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const c: any = { offerId: 'ferragens', companyCash: 50000, contratos: campanha ? [{ id: campanha, inicio: 1, prazo: 1 }] : [] };
  const itens: any[] = CATALOGO.ferragens.slice(0, 10).map((p) => ({ id: p.id, productId: p.id, cost: p.custo, stock: 10,
    areas: { centro: { qtd: 4, alvo: 4, margem: 20 }, frente: { qtd: 3, alvo: 3, margem: 20 } } }));
  const equipe = (['comprador', 'repositor', 'vendedor'] as const).map((funcao) => ({ funcao, nivel, estrategia: 'vendidos', caixaMinimo: 0 }));
  const levas = new Set<number>();
  for (let i = 0; i < 86_400_000 / R.INTERVALO_VISITA; i++) levas.add(R.simularLeva(c, itens, equipe, i * R.INTERVALO_VISITA, 1, sorte).visitantes);
  assert.ok(levas.size >= 3, 'o número de visitantes precisa variar');
  const custo = 3 * R.NIVEIS[nivel].custo + 300 + (R.CAMPANHAS.find((x) => x.id === campanha)?.parcela ?? 0) + (campanha ? 2500 : 0);
  const lucro = itens.reduce((a, i) => a + (i.vendidos ?? 0) * i.cost * 0.2, 0) - custo;
  return Math.round(lucro);
}

test('balanceamento', () => {
  const r = { iniciante: rodada(0), especialista: rodada(2), comRadio: rodada(2, 'radio') };
  console.log(r);
  assert.ok(r.iniciante > 0);
  assert.ok(r.especialista < r.iniciante);
  assert.ok(r.comRadio > r.especialista);
});

test('assistentes pagam e contratam com 1 turno', async () => {
  await assert.rejects(() => R.pagarTudo('u', 'c'), /Contrate/);
  await R.contratar('u', 'c', 'financeiro', 0);
  await R.contratar('u', 'c', 'marketing', 0);
  await R.ajustar('c', 'marketing', { campanhas: ['panfletagem'], prazo: 2 });
  await R.cuidarPublicidade('u', 'c');
  await R.pagarTudo('u', 'c');
  const c = await loja();
  assert.equal(c.companyCash, 20000 - 1430 * 2 - 500 - 300 - 1430 * 2 - 300);
  assert.equal((await getDoc(doc(db, 'users', 'u'))).data().turns, 46);
  await assert.rejects(() => R.cuidarPublicidade('u', 'c'), /Nada/);
});

test('quarta vaga exige ampliar; repositor segue a ordem do jogador; a prazo entra depois', async () => {
  for (const f of ['comprador', 'repositor', 'vendedor']) await R.contratar('u', 'c', f, 0);
  await assert.rejects(() => R.contratar('u', 'c', 'caixa', 0), /vaga/);
  const item = (id: string, stock: number, qtd: number) => ({ id, productId: id, cost: 8, stock, areas: { centro: { qtd, alvo: qtd || 5, margem: 20 } } });
  const c: any = { offerId: 'ferragens', companyCash: 0, funcoes: { repositor: { centro: { estrategia: 'ordem', ordem: ['prego', 'bucha'] } } } };
  const itens = [item('bucha', 30, 0), item('prego', 30, 0)];
  R.simularLeva(c, itens, [{ funcao: 'repositor', nivel: 0 }], 0, 1, () => 0);
  assert.equal(c.feed.find((e: any) => e.msg.includes('repôs')).detalhes[0], '5x Prego (pacote) em Centro da loja');
  const d: any = { offerId: 'ferragens', companyCash: 0, aPrazo: true };
  const op = [{ funcao: 'caixa', nivel: 0 }];
  let s = 7; const sorte = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const loj = [item('parafuso', 0, 100)];
  for (let i = 0; i < 400; i++) R.simularLeva(d, loj, op, i * 20000, 1, sorte);
  assert.ok(d.receber[0].valor > 0);
  const antes = d.companyCash, devido = d.receber[0].valor;
  R.simularLeva(d, [], op, 0, 2, () => 0.999);
  assert.ok(Math.abs(d.companyCash - antes - devido) < 0.01);
});

test('a cada 4 minutos; compra o personalizado; margem do repositor é fixa', () => {
  const c: any = { offerId: 'ferragens', companyCash: 5000, funcoes: { comprador: { estrategia: 'escolhidos', caixaMinimo: 0, produtos: ['cadeado'] }, repositor: { margens: { prego: 25 } } } };
  const itens: any[] = [{ id: 'p', productId: 'prego', cost: 5, stock: 0, areas: { centro: { qtd: 5, alvo: 5, margem: 70 } } }];
  const equipe = ['comprador', 'repositor'].map((funcao) => ({ funcao, nivel: 0, companyId: 'c', ownerId: 'u' }));
  for (let i = 0; i < 24; i++) R.simularLeva(c, itens, equipe, i * R.INTERVALO_VISITA, 1, () => 0);
  assert.equal(itens.find((i) => i.productId === 'cadeado').stock, 30);
  assert.equal(itens[0].areas.centro.margem, 25);
  assert.equal(c.feed.filter((e: any) => e.msg.includes('comprou')).length, 1);
});

test('renomear fica mais caro; falência cobra contas e devolve 70%', async () => {
  await setDoc(doc(db, 'users', 'u'), { turns: 50, personalCash: 600 });
  await R.renomear('u', 'c', 'Nova');
  await assert.rejects(() => R.renomear('u', 'c', 'Outra'), /insuficiente/);
  const c = await loja();
  const d = R.declaracao({ ...c, companyCash: 0, contas: [{ id: 'x', desc: 'x', valor: 1e9, vence: 1 }] }, [], [], 2);
  assert.equal(d.imovel, d.investido * 0.7);
  assert.ok(d.total < 0);
  await R.fecharLoja('u', 'c');
  assert.equal((await getDoc(doc(db, 'companies', 'c'))).data(), undefined);
});

const { atualizarCorreio }: any = await import("../lib/correio.ts").then((m: any) => m.default ?? m);
const { getDocs, collection }: any = await import("../lib/localdb.ts").then((m: any) => m.default ?? m);
const emails = async () => (await getDocs(collection(db, 'emails'))).docs.map((d: any) => d.id).sort();

test('correio: relatório, aviso e marco chegam uma vez só', async () => {
  await setDoc(doc(db, 'users', 'u'), { turns: 50, personalCash: 0, createdAt: Date.now() - 86_400_000 });
  await setDoc(doc(db, 'users', 'local'), { createdAt: Date.now() - 86_400_000 }); // define a rodada 2
  await setDoc(doc(db, 'companies', 'c'), { ownerId: 'u', offerId: 'ferragens', companyCash: 0, fluxo: { 1: { receita: 100, despesa: 40 } }, contas: [{ id: 'x_1', desc: 'x', valor: 50, vence: 1 }] });
  await atualizarCorreio('u');
  const primeiro = await emails();
  assert.deepEqual(primeiro, ['aviso_c_atraso_2', 'marco_primeiro_lucro', 'rel_c_1', 'versao_1.10.0']);
  await atualizarCorreio('u');
  assert.deepEqual(await emails(), primeiro);
});

test('comprador sem trabalho não reinicia o relógio', () => {
  const c: any = { offerId: 'ferragens', companyCash: 0 };
  R.simularLeva(c, [], [{ funcao: 'comprador', nivel: 0 }], 0, 1, () => 0.999999);
  assert.equal(c.ultimos.comprador, undefined);
});

test('prazo: parcelas, teto, antecipação e recebimento com contas atrasadas', () => {
  const op = [{ funcao: 'caixa', nivel: 0 }];
  const vender = (prazo: any) => {
    let s = 7; const sorte = () => (s = (s * 48271) % 2147483647) / 2147483647;
    const c: any = { offerId: 'ferragens', companyCash: 0, aPrazo: true, prazo };
    const itens = [{ id: 'p', productId: 'parafuso', cost: 8, stock: 0, areas: { centro: { qtd: 500, alvo: 500, margem: 20 } } }];
    for (let i = 0; i < 600; i++) R.simularLeva(c, itens, op, i * 20000, 1, sorte);
    return c;
  };
  const tres = vender({ parcelas: 3, limite: 40 });
  assert.deepEqual(tres.receber.map((x: any) => x.vence), [2, 3, 4]);
  assert.ok(tres.doPrazo.prazo <= tres.doPrazo.total * 0.4 + R.FOLGA_TETO);
  assert.ok(!vender({ meio: 'cartao', antecipar: true }).receber?.length);
  assert.ok(!vender({ minima: 1000 }).receber?.length);
  const c: any = { offerId: 'ferragens', companyCash: 0, contas: [{ id: 'x', desc: 'x', valor: 9999, vence: 1 }], receber: [{ vence: 2, valor: 100 }] };
  R.simularLeva(c, [], [], 0, 2, () => 0.999);
  assert.equal(c.companyCash, 100);
});

test('atividade detalha Pix, parcelas e cancelamentos, e o caixa fecha', () => {
  let s = 7; const sorte = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const c: any = { offerId: 'ferragens', companyCash: 0, aPrazo: true, prazo: { parcelas: 2, descontoPix: 10 } };
  const itens = [{ id: 'p', productId: 'parafuso', cost: 8, stock: 0, areas: { centro: { qtd: 500, alvo: 500, margem: 20 } } }];
  let pix = false, parcelado = false, cancelou = false, somado = 0;
  const inicio = new Date('2026-12-30T12:00:00-03:00').getTime(); // horário fixo: de madrugada entra pouca gente
  for (let i = 0; i < 600; i++) {
    const antes = c.companyCash;
    R.simularLeva(c, itens, [{ funcao: 'caixa', nivel: 0 }], inicio + i * 20000, 1, sorte);
    for (const e of c.feed.filter((x: any) => Math.floor((x.t - inicio) / 20000) === i)) {
      pix ||= e.msg.includes('Pix'); parcelado ||= e.msg.includes('2x de'); cancelou ||= e.msg.includes('cancelou');
      const r = e.detalhes?.find((d: string) => d.startsWith('Recebido agora'));
      if (r) somado += Number(r.split('R$ ')[1].replace(',', '.'));
    }
    assert.ok(c.companyCash >= antes);
  }
  assert.ok(pix && parcelado && cancelou);
  assert.ok(Math.abs(c.companyCash - somado) < 1);
});

test('calote só no vencimento; atraso volta na rodada seguinte; teto não trava a primeira venda', () => {
  const boleto = (venda: string) => ({ venda, d: venda, v: 10, risco: 0.02 });
  const conta = () => ({ offerId: 'ferragens', companyCash: 0, receber: [{ vence: 2, valor: 10, itens: [], boletos: [boleto('a')] }, { vence: 3, valor: 10, itens: [], boletos: [boleto('a')] }] });
  const calote: any = conta();
  R.simularLeva(calote, [], [], 0, 2, () => 0.001);
  assert.equal(calote.companyCash, 0);
  assert.equal(calote.calotes, 20);
  const atraso: any = conta();
  R.simularLeva(atraso, [], [], 0, 2, () => 0.05);
  assert.equal(atraso.receber[0].valor, 20.2);
  R.simularLeva(atraso, [], [], 0, 3, () => 0.99);
  assert.equal(atraso.companyCash, 20.2);
  let s = 7; const sorte = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const c: any = { offerId: 'ferragens', companyCash: 0, aPrazo: true, prazo: { limite: 20 } };
  const itens = [{ id: 'p', productId: 'parafuso', cost: 8, stock: 0, areas: { centro: { qtd: 50, alvo: 50, margem: 20 } } }];
  for (let i = 0; i < 100 && !c.doPrazo?.total; i++) R.simularLeva(c, itens, [{ funcao: 'caixa', nivel: 0 }], i * 20000, 1, sorte);
  assert.ok(c.doPrazo.total <= R.FOLGA_TETO);
  for (let i = 100; i < 200 && !c.doPrazo.prazo; i++) R.simularLeva(c, itens, [{ funcao: 'caixa', nivel: 0 }], i * 20000, 1, sorte);
  assert.ok(c.doPrazo.prazo > 0);
});

test('formas desmarcadas não são usadas; taxas configuráveis; loja antiga é convertida', () => {
  const antiga = R.regrasPrazo({ prazo: { meio: 'crediario', cartaoVista: false, credito: 'todos' } });
  assert.deepEqual([antiga.parcCartao, antiga.boleto, antiga.debito, antiga.credito, antiga.analise], [false, true, false, false, 'todos']);
  let s = 7; const sorte = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const c: any = { offerId: 'ferragens', companyCash: 0, aPrazo: true, prazo: { dinheiro: false, pix: false, credito: false, parcCartao: false, boleto: false, taxaDebito: 10 } };
  const itens = [{ id: 'p', productId: 'parafuso', cost: 8, stock: 0, areas: { centro: { qtd: 500, alvo: 500, margem: 20 } } }];
  for (let i = 0; i < 300; i++) R.simularLeva(c, itens, [{ funcao: 'caixa', nivel: 0 }], i * 20000, 1, sorte);
  const compras = c.feed.filter((e: any) => e.msg.startsWith('✅'));
  assert.ok(compras.length && compras.every((e: any) => e.msg.endsWith('Débito') && e.detalhes.some((d: string) => d.startsWith('Taxa da maquininha (10%)'))));
});

test('a margem vale para o produto em todos os cômodos', async () => {
  const antigo = R.normalizar({ areas: { fundos: { qtd: 1, alvo: 1, margem: 50 }, vitrine: { qtd: 1, alvo: 1, margem: 20 } } }, 'x');
  assert.equal(antigo.areas.fundos.margem, 20);
  const item = { id: 'i', companyId: 'c', ownerId: 'u', productId: 'prego', cost: 5, stock: 5, areas: { centro: { qtd: 2, alvo: 2, margem: 20 } } };
  await setDoc(doc(db, 'inventory', 'i'), item);
  await R.expor('u', item, 'fundos', 3, 35, [item]);
  const d = (await getDoc(doc(db, 'inventory', 'i'))).data();
  assert.deepEqual([d.areas.centro.margem, d.areas.fundos.margem], [35, 35]);
});

test('produto sem unidades some da listagem sem sair do estoque, e volta quando reposto', () => {
  const item: any = { productId: 'prego', stock: 5, areas: { centro: { qtd: 0, alvo: 0, margem: 20 } } };
  assert.equal(R.expostos([item], 'centro').length, 0);
  assert.equal(item.stock, 5);
  item.areas.centro.qtd = 2;
  assert.equal(R.expostos([item], 'centro').length, 1);
});

test('margem ajustada fora do mostruário persiste e vale ao expor', async () => {
  const item: any = { id: 'm', companyId: 'c', ownerId: 'u', productId: 'prego', cost: 5, stock: 5, areas: {} };
  await setDoc(doc(db, 'inventory', 'm'), item);
  await R.ajustarMargem('u', item, 42);
  const salvo = R.normalizar((await getDoc(doc(db, 'inventory', 'm'))).data(), 'm');
  assert.equal(salvo.margem, 42);
  assert.deepEqual(salvo.areas, {});
});

test('todo visitante deixa avaliação coerente com a visita', () => {
  let s = 7; const sorte = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const c: any = { offerId: 'ferragens', companyCash: 0 };
  const itens = [{ id: 'p', productId: 'parafuso', cost: 8, stock: 0, areas: { centro: { qtd: 500, alvo: 500, margem: 70 } } }];
  let visitas = 0;
  for (let i = 0; i < 100; i++) visitas += R.simularLeva(c, itens, [], i * 20000, 1, sorte).visitantes;
  assert.equal(c.avaliacoes.length, Math.min(visitas, 100));
  assert.ok(c.avaliacoes[0].t >= c.avaliacoes.at(-1).t);
  assert.ok(c.avaliacoes.some((a: any) => !a.comprou && a.motivo.includes('caro')));
  itens[0].areas.centro.margem = 20;
  for (let i = 100; i < 200; i++) R.simularLeva(c, itens, [], i * 20000, 1, sorte);
  assert.ok(c.avaliacoes.some((a: any) => a.comprou && a.produto === 'parafuso' && a.gostou.includes('Gostou')));
  const vazia: any = { offerId: 'ferragens', companyCash: 0 };
  for (let i = 0; i < 20; i++) R.simularLeva(vazia, [], [], i * 20000, 1, sorte);
  assert.ok(vazia.avaliacoes.length && vazia.avaliacoes.every((a: any) => !a.comprou && a.motivo.includes('Não havia') && a.faltou.includes('Sentiu falta')));
});

const A = await import('../lib/aprendizado');

test('placar vai até 100, publica o resumo, zera e recomeça', () => {
  let s = 7; const sorte = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const c: any = { offerId: 'ferragens', companyCash: 0 };
  const itens = [{ id: 'p', productId: 'parafuso', cost: 8, stock: 0, areas: { centro: { qtd: 900, alvo: 900, margem: 20 } } }];
  const equipe = [{ funcao: 'comprador', nivel: 0 }, { funcao: 'repositor', nivel: 2 }];
  let visitas = 0;
  for (let i = 0; visitas <= 100; i++) visitas += R.simularLeva(c, itens, equipe, i * 20000, 1, sorte).visitantes;
  assert.equal(c.lote.n, visitas - 100);
  const resumo = c.feed.find((e: any) => e.msg.startsWith('📊'));
  assert.ok(resumo.detalhes.some((d: string) => d.startsWith('Entregue a: Comprador e Repositor')));
  assert.ok(c.aprendizado.comprador.produtos.parafuso > 0 && c.aprendizado.repositor.areas.centro !== undefined);
});

test('demanda nova muda a estratégia aos poucos, e mais rápido com mais competência', () => {
  const lote = (id: string) => ({ n: 100, faltas: { [id]: 50 }, elogios: {}, criticas: {}, motivos: {}, areas: {} });
  const rodar = (nivel: number) => {
    const c: any = {}, eq = new Map([['comprador', { nivel }]]);
    A.aprender(c, lote('prego'), eq, () => 0.5);
    A.aprender(c, lote('parafuso'), eq, () => 0.5);
    return c.aprendizado.comprador.produtos;
  };
  const fraco = rodar(0), bom = rodar(2);
  assert.ok(fraco.prego > 0 && fraco.parafuso > 0);
  assert.ok(bom.parafuso > bom.prego && bom.parafuso > fraco.parafuso);
});

test('funcionário começa como aprendiz, é alertado, promovido e nunca demitido sozinho', () => {
  const e = { funcao: 'comprador', nivel: 2 };
  const c: any = {};
  assert.equal(R.salarioDe(c, e), A.SALARIO_APRENDIZ);
  const virar = (rodada: number, valor: number) => { A.gerou(c, 'comprador', valor); return A.avaliarRetorno(c, rodada, [e], () => 3600); };
  A.avaliarRetorno(c, 1, [e], () => 3600);
  virar(2, 0);
  assert.equal(virar(3, 0)[0].tipo, 'alerta');
  virar(4, 4000);
  assert.equal(virar(5, 4000)[0].tipo, 'promovido');
  assert.equal(R.salarioDe(c, e), 3600);
});

const { recarregarTurnos }: any = await import("../lib/turnos.ts").then((m: any) => m.default ?? m);

test('turnos recarregam pelo tempo fora, com teto e sem duplicar', () => {
  const r = recarregarTurnos(10, 0, 17 * 60_000);
  assert.deepEqual(r, { turns: 13, lastTurnUpdate: 15 * 60_000 });
  assert.equal(recarregarTurnos(r.turns, r.lastTurnUpdate, 17 * 60_000), null);
  assert.equal(recarregarTurnos(10, 0, 86_400_000).turns, 50);
});

test('contas em aberto seguem o salário atual; vencidas ficam no histórico', () => {
  const sal = (r: number) => ({ id: `sal_vendedor_${r}`, desc: 'Salário', valor: 1430, vence: r });
  const c: any = { contas: [sal(1), sal(2), sal(3)], geradoAte: 3 };
  R.gerarContas(c, [{ funcao: 'vendedor', nivel: 0 }], 2);
  const valores = Object.fromEntries(c.contas.filter((x: any) => x.id.startsWith('sal_')).map((x: any) => [x.vence, x.valor]));
  assert.equal(valores[1], 1430);
  assert.equal(valores[2], 715);
  assert.equal(valores[3], undefined); // com conta vencida não há salário futuro
});

test('redução automática atualiza as contas e entra na atividade', () => {
  const c: any = { offerId: 'ferragens', companyCash: 50000, rodadaRetorno: 1, retorno: { vendedor: { promovido: true, ruins: 1, valor: 0 } } };
  const e = [{ funcao: 'vendedor', nivel: 0, nome: 'Nico' }];
  R.gerarContas(c, e, 1);
  R.simularLeva(c, [], e, Date.now(), 2, () => 0.99);
  assert.ok(c.contas.filter((x: any) => x.id.startsWith('sal_') && x.vence >= 2).every((x: any) => x.valor === 715));
  assert.ok(c.feed.some((x: any) => x.msg.includes('R$ 1430,00 → R$ 715,00')));
});

test('ausência longa processa até o limite, avisa e não duplica', async () => {
  const antes = Date.now() - 48 * 3_600_000;
  await setDoc(doc(db, 'companies', 'c'), { ...(await loja()), lastSaleAt: antes });
  await R.processarVendas('u');
  const c = await loja();
  assert.match(c.resumo.msg, /últimas 24h/);
  await R.processarVendas('u');
  assert.deepEqual(await loja(), c);
});
