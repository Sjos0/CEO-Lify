// Regras da loja: compra -> estoque -> áreas de venda -> venda automática, com equipe, contas e publicidade.
import { db, collection, doc, getDoc, getDocs, query, where, writeBatch, increment, setDoc } from '@/lib/localdb';
import { CATALOGO, MARGEM_SUGERIDA, type Loja, type Produto } from '@/lib/produtos';
import { getCurrentRound } from '@/lib/gameLoop';
import { comercioOffers, propertiesList } from '@/lib/gameData';

export const CAPACIDADE = 150;
export const MAX_EQUIPE = 3;
export const INTERVALO_VISITA = 20 * 1000;
const POR_DOIS_MIN = (2 * 60 * 1000) / INTERVALO_VISITA;
const MAX_VISITAS = 4320; // até 24h com o app fechado
const DIA = 24 * 60 * 60 * 1000;
/** Média de visitantes a cada 2 minutos sem publicidade: lojas de item barato precisam de mais gente. */
export const BASE_VISITAS: Record<Loja, number> = { bijuterias: 8, ferragens: 4, roupas: 1.5 };
export const ESSENCIAIS = [{ id: 'energia', nome: 'Energia', valor: 150 }, { id: 'agua', nome: 'Água', valor: 150 }];
export const CAMPANHAS = [
  { id: 'panfletagem', nome: 'Panfletagem', tipo: 'Publicidade', sinal: 500, parcela: 300, multa: 300, visitas: 1 },
  { id: 'carro', nome: 'Carro de som', tipo: 'Publicidade', sinal: 700, parcela: 600, multa: 750, visitas: 2 },
  { id: 'radio', nome: 'Anúncio em rádio', tipo: 'Publicidade', sinal: 2500, parcela: 1500, multa: 1200, visitas: 4 },
  { id: 'tv', nome: 'Anúncio em TV regional', tipo: 'Publicidade', sinal: 20000, parcela: 8000, multa: 8000, visitas: 20 },
  { id: 'website', nome: 'Website', tipo: 'Tecnologia', sinal: 5000, parcela: 1200, multa: 1200, visitas: 2 },
] as const;

/** Salário + encargos por rodada. O nível define o desempenho. */
export const NIVEIS = [
  { nome: 'Iniciante', estrelas: 2, custo: 1945.2, atributos: ['C', 'D', 'C', 'D'], ritmo: 1 / 2, lote: 30, venda: 1.15 },
  { nome: 'Intermediário', estrelas: 3.5, custo: 2700, atributos: ['B', 'B', 'C', 'B'], ritmo: 1 / 3, lote: 22, venda: 1.25 },
  { nome: 'Especialista', estrelas: 5, custo: 3600, atributos: ['A', 'A', 'A', 'A'], ritmo: 1 / 2, lote: 30, venda: 1.4 },
] as const;
export const ATRIBUTOS = ['Experiência', 'Trabalho em grupo', 'Profissionalismo', 'Comunicação'];
export const CANDIDATOS: Record<Funcao, string[]> = {
  comprador: ['Beto Souza', 'Carla Nunes', 'Ralph Lemes'],
  repositor: ['Duda Alves', 'Igor Matos', 'Ana Braga'],
  vendedor: ['Nico Prado', 'Lia Torres', 'Henrique Lima'],
};
export const FUNCOES: Record<Funcao, { nome: string; faz: string }> = {
  comprador: { nome: 'Comprador', faz: 'Repõe o estoque sozinho, respeitando o caixa mínimo.' },
  repositor: { nome: 'Repositor', faz: 'Leva produtos do estoque para as áreas de venda.' },
  vendedor: { nome: 'Vendedor', faz: 'Aumenta a chance de o visitante comprar.' },
};

export interface Conta { id: string; desc: string; valor: number; vence: number }
export interface Contrato { id: string; inicio: number; prazo: number }
export interface Evento { t: number; msg: string; detalhes?: string[]; produto?: string; d?: number }
export interface Hora { h: number; vendas: number; receita: number; lucro: number; visitantes: number; compradores: number }
export type Fluxo = Record<string, { receita: number; despesa: number }>;

// peso = quanto a área chama atenção dos visitantes
export const AREAS = [
  { id: 'vitrine', nome: 'Vitrine', cap: 30, peso: 4 },
  { id: 'frente', nome: 'Frente da loja', cap: 30, peso: 3 },
  { id: 'centro', nome: 'Centro da loja', cap: 45, peso: 2 },
  { id: 'fundos', nome: 'Fundos', cap: 45, peso: 1 },
] as const;
export type AreaId = (typeof AREAS)[number]['id'];

export interface Vaga { qtd: number; alvo: number; margem: number }
export interface Item {
  id: string; companyId: string; ownerId: string; productId: string; cost: number;
  stock: number; areas: Partial<Record<AreaId, Vaga>>;
}
export type Funcao = 'comprador' | 'repositor' | 'vendedor';
export type Estrategia = 'vendidos' | 'lucro' | 'qualidade';

const centavos = (v: number) => Math.round(v * 100) / 100;
export const precoVenda = (custo: number, margem: number) => centavos((custo * (100 + margem)) / 100);
export const naLoja = (i: Item) => Object.values(i.areas ?? {}).reduce((a, v) => a + (v?.qtd ?? 0), 0);
export const naArea = (itens: Item[], area: AreaId) => itens.reduce((a, i) => a + (i.areas?.[area]?.qtd ?? 0), 0);
export const noEstoque = (itens: Item[]) => itens.reduce((a, i) => a + i.stock, 0);

/** Converte o mostruário único da v1.1 para a área "centro". */
export function normalizar(d: any, id: string): Item {
  const { shelf, margin, ...resto } = d;
  const areas = d.areas ?? (shelf > 0 ? { centro: { qtd: shelf, alvo: shelf, margem: margin ?? 0 } } : {});
  return { ...resto, id, areas };
}

export function chanceDeCompra(loja: Loja, margem: number, estrelas: number) {
  const [min, max] = MARGEM_SUGERIDA[loja];
  const preco = Math.max(0, 1 - Math.max(0, margem - min) / (2 * max - min));
  return 0.6 * preco * (0.5 + estrelas / 10);
}


const ler = async (col: string, id: string): Promise<any> => (await getDoc(doc(db, col, id))).data();
const lista = async (col: string, campo: string, valor: string) =>
  (await getDocs(query(collection(db, col), where(campo, '==', valor)))).docs;

export const nivelDe = (e: any) => NIVEIS[e.nivel ?? 0];
export const capEstoque = (c: any) => CAPACIDADE * (c.nivelEstoque ?? 1);
export const capArea = (c: any, area: AreaId) => AREAS.find((a) => a.id === area)!.cap * (c.nivelMostruario ?? 1);
export const custoAmpliar = (c: any, nivel: number) => (comercioOffers.find((o) => o.id === c.offerId)?.basePrice ?? 0) * nivel;
export const atrasadas = (c: any, rodada: number): Conta[] => (c.contas ?? []).filter((x: Conta) => x.vence < rodada);
export const ativos = (c: any, rodada: number): Contrato[] => (c.contratos ?? []).filter((k: Contrato) => rodada < k.inicio + k.prazo);
/** Valor do negócio: fundação + imóvel + ampliações. */
export function patrimonioDe(c: any) {
  let v = (comercioOffers.find((o) => o.id === c.offerId)?.basePrice ?? 0) + (propertiesList.find((p) => p.id === c.imovelId)?.priceValue ?? 0);
  for (const nivel of [c.nivelEstoque ?? 1, c.nivelMostruario ?? 1]) for (let n = 1; n < nivel; n++) v += custoAmpliar(c, n);
  return v;
}

function anotar(c: any, rodada: number, campo: 'receita' | 'despesa', valor: number) {
  const fluxo: Fluxo = (c.fluxo ??= {});
  const r = (fluxo[rodada] ??= { receita: 0, despesa: 0 });
  r[campo] = centavos(r[campo] + valor);
  for (const k of Object.keys(fluxo)) if (Number(k) < rodada - 9) delete fluxo[k];
}

/** Cria as contas até 3 rodadas à frente. Com conta vencida, a equipe para e não gera salário novo. */
export function gerarContas(c: any, equipe: any[], rodada: number) {
  c.contas ??= [];
  c.pagas ??= [];
  if (c.divida > 0) c.contas.push({ id: 'divida', desc: 'Salários atrasados', valor: c.divida, vence: rodada });
  delete c.divida;
  const parada = atrasadas(c, rodada).length > 0;
  if (parada) c.contas = c.contas.filter((x: Conta) => !(x.id.startsWith('sal_') && x.vence > rodada));
  const tem = new Set([...c.pagas, ...c.contas.map((x: Conta) => x.id)]);
  const criar = (id: string, desc: string, valor: number, vence: number) => {
    if (!tem.has(id)) c.contas.push({ id, desc, valor, vence });
  };
  for (let r = Math.min((c.geradoAte ?? rodada) + 1, rodada + 1); r <= rodada + 3; r++) {
    for (const s of ESSENCIAIS) criar(`${s.id}_${r}`, `Serviço de ${s.nome.toLowerCase()}`, s.valor, r);
    if (!parada) for (const e of equipe) criar(`sal_${e.funcao}_${r}`, `Salário + encargos de ${e.nome ?? FUNCOES[e.funcao as Funcao].nome}`, nivelDe(e).custo, r);
  }
  c.geradoAte = rodada + 3;
  c.pagas = c.pagas.filter((id: string) => id === 'divida' ? false : Number(id.split('_').pop()) >= rodada);
}

/** Gasta 1 turno e aplica a mudança na loja, tudo de uma vez. A função devolve o custo, pago do caixa. */
async function operar(userId: string, companyId: string, mudar: (c: any, rodada: number, equipe: any[]) => number) {
  const u = await ler('users', userId);
  if ((u?.turns ?? 0) < 1) throw new Error('Sem turnos. Um novo turno chega a cada 5 minutos.');
  const c = { ...(await ler('companies', companyId)) };
  const equipe = (await lista('employees', 'companyId', companyId)).map((d) => d.data());
  const rodada = getCurrentRound();
  gerarContas(c, equipe, rodada);
  const custo = mudar(c, rodada, equipe);
  if (custo > (c.companyCash ?? 0)) throw new Error('Caixa da empresa insuficiente.');
  c.companyCash = centavos((c.companyCash ?? 0) - custo);
  if (custo) anotar(c, rodada, 'despesa', custo);
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', userId), { turns: increment(-1), ...(u.turns >= 50 ? { lastTurnUpdate: Date.now() } : {}) });
  batch.set(doc(db, 'companies', companyId), c);
  return batch;
}

export async function comprar(userId: string, companyId: string, produto: Produto, qtd: number, itens: Item[]) {
  if (!Number.isInteger(qtd) || qtd < 1) throw new Error('Quantidade inválida.');
  const batch = await operar(userId, companyId, (c) => {
    const livre = capEstoque(c) - noEstoque(itens);
    if (qtd > livre) throw new Error(`Só cabem mais ${livre} no estoque.`);
    return centavos(produto.custo * qtd);
  });
  const atual = itens.find((i) => i.productId === produto.id);
  const { id: _id, ...anterior } = atual ?? ({} as Item);
  batch.set(doc(db, 'inventory', `${companyId}_${produto.id}`), {
    ...anterior, companyId, ownerId: userId, productId: produto.id, cost: produto.custo,
    stock: (atual?.stock ?? 0) + qtd, areas: atual?.areas ?? {},
  });
  await batch.commit();
}

export async function expor(userId: string, item: Item, area: AreaId, qtd: number, margem: number, itens: Item[]) {
  const antes = item.areas[area]?.qtd ?? 0;
  const nome = AREAS.find((a) => a.id === area)!.nome;
  if (!Number.isInteger(qtd) || qtd < 0 || qtd > item.stock + antes) throw new Error(`Escolha de 0 a ${item.stock + antes}.`);
  const batch = await operar(userId, item.companyId, (c) => {
    const livre = capArea(c, area) - (naArea(itens, area) - antes);
    if (qtd > livre) throw new Error(`Só cabem ${livre} em ${nome}.`);
    if (noEstoque(itens) + antes - qtd > capEstoque(c)) throw new Error('Não há espaço no estoque para devolver.');
    return 0;
  });
  const areas = { ...item.areas };
  if (qtd) areas[area] = { qtd, alvo: qtd, margem };
  else delete areas[area];
  batch.update(doc(db, 'inventory', item.id), { areas, stock: item.stock + antes - qtd });
  await batch.commit();
}

/** O primeiro salário é pago na contratação; os próximos viram contas a pagar. */
export async function contratar(userId: string, companyId: string, funcao: Funcao, nivel: number) {
  const nome = CANDIDATOS[funcao][nivel];
  const novo = { companyId, ownerId: userId, funcao, nivel, nome, ...(funcao === 'comprador' ? { estrategia: 'vendidos', caixaMinimo: 1000 } : {}) };
  const batch = await operar(userId, companyId, (c, rodada, equipe) => {
    if (equipe.some((e) => e.funcao === funcao)) throw new Error('Essa função já está ocupada.');
    c.pagas = c.pagas.filter((id: string) => !id.startsWith(`sal_${funcao}_`));
    gerarContas(c, [...equipe, novo], rodada);
    return NIVEIS[nivel].custo;
  });
  batch.set(doc(db, 'employees', `${companyId}_${funcao}`), novo);
  await batch.commit();
}

/** Demitir não gasta turno; salários ainda não vencidos são cancelados. */
export async function demitir(id: string) {
  const e = await ler('employees', id);
  const c = { ...(await ler('companies', e.companyId)) };
  const rodada = getCurrentRound();
  c.contas = (c.contas ?? []).filter((x: Conta) => !(x.id.startsWith(`sal_${e.funcao}_`) && x.vence > rodada));
  const batch = writeBatch(db);
  batch.set(doc(db, 'companies', e.companyId), c);
  batch.delete(doc(db, 'employees', id));
  await batch.commit();
}

export const ajustarComprador = async (id: string, estrategia: Estrategia, caixaMinimo: number) => {
  const atual = await ler('employees', id);
  await setDoc(doc(db, 'employees', id), { ...atual, estrategia, caixaMinimo });
};

export async function contratarServico(userId: string, companyId: string, id: string, prazo: number) {
  const s = CAMPANHAS.find((x) => x.id === id)!;
  const batch = await operar(userId, companyId, (c, rodada) => {
    if (ativos(c, rodada).some((k) => k.id === id)) throw new Error('Esse contrato já está ativo.');
    c.contratos = [...ativos(c, rodada), { id, inicio: rodada, prazo }];
    for (let n = 1; n <= prazo; n++) c.contas.push({ id: `${id}${n}_${rodada + n}`, desc: `${s.nome} (parcela ${n} de ${prazo})`, valor: s.parcela, vence: rodada + n });
    return s.sinal;
  });
  await batch.commit();
}

export async function cancelarServico(userId: string, companyId: string, id: string) {
  const s = CAMPANHAS.find((x) => x.id === id)!;
  const batch = await operar(userId, companyId, (c, rodada) => {
    c.contratos = (c.contratos ?? []).filter((k: Contrato) => k.id !== id);
    c.contas = c.contas.filter((x: Conta) => !(x.id.startsWith(id) && x.vence > rodada));
    return s.multa;
  });
  await batch.commit();
}

export async function ampliar(userId: string, companyId: string, campo: 'nivelEstoque' | 'nivelMostruario') {
  const batch = await operar(userId, companyId, (c) => {
    const nivel = c[campo] ?? 1;
    if (nivel >= 3) throw new Error('Nível máximo.');
    c[campo] = nivel + 1;
    return custoAmpliar(c, nivel);
  });
  await batch.commit();
}

/** Pagar contas não gasta turno. Sem `id`, paga tudo o que vence até a próxima rodada. */
export async function pagarContas(companyId: string, id?: string) {
  const c = { ...(await ler('companies', companyId)) };
  const rodada = getCurrentRound();
  const alvo: Conta[] = (c.contas ?? []).filter((x: Conta) => (id ? x.id === id : x.vence <= rodada + 1));
  const total = centavos(alvo.reduce((a, x) => a + x.valor, 0));
  if (total > (c.companyCash ?? 0)) throw new Error('Caixa da empresa insuficiente.');
  c.companyCash = centavos(c.companyCash - total);
  c.contas = c.contas.filter((x: Conta) => !alvo.includes(x));
  c.pagas = [...(c.pagas ?? []), ...alvo.map((x) => x.id)];
  anotar(c, rodada, 'despesa', total);
  await setDoc(doc(db, 'companies', companyId), c);
}

export async function transferir(userId: string, companyId: string, valor: number) {
  const u = await ler('users', userId);
  const c = await ler('companies', companyId);
  if (!valor || (valor > 0 ? valor > u.personalCash : -valor > c.companyCash)) throw new Error('Saldo insuficiente.');
  const batch = await operar(userId, companyId, (loja) => {
    loja.companyCash = centavos((loja.companyCash ?? 0) + valor);
    return 0;
  });
  batch.update(doc(db, 'users', userId), { personalCash: increment(-valor) });
  await batch.commit();
}

function repor(itens: Item[], c: any, max: number) {
  const feito: string[] = [];
  for (const { id, nome } of AREAS)
    for (const i of itens) {
      const vaga = i.areas[id];
      if (!vaga) continue;
      const n = Math.max(0, Math.min(vaga.alvo - vaga.qtd, i.stock, capArea(c, id) - naArea(itens, id), max));
      if (!n) continue;
      vaga.qtd += n;
      i.stock -= n;
      max -= n;
      feito.push(`${n}x ${CATALOGO[c.offerId as Loja].find((p) => p.id === i.productId)?.nome} em ${nome}`);
    }
  return feito;
}

/** Compra os produtos expostos que estão acabando, até `max` unidades. */
function abastecer(c: any, itens: Item[], caixa: number, estrategia: Estrategia, max: number) {
  const nota = (i: Item) => {
    const p = CATALOGO[c.offerId as Loja].find((x) => x.id === i.productId)!;
    if (estrategia === 'qualidade') return p.estrelas;
    if (estrategia === 'lucro') return p.custo * Math.max(...Object.values(i.areas).map((v) => v!.margem));
    return (i as any).vendidos ?? 0;
  };
  let gasto = 0;
  const feito: string[] = [];
  const fila = itens.filter((i) => Object.keys(i.areas).length && i.stock < 5).sort((a, b) => nota(b) - nota(a));
  for (const i of fila) {
    const n = Math.min(10, max, capEstoque(c) - noEstoque(itens), Math.floor((caixa - gasto) / i.cost));
    if (n <= 0) continue;
    i.stock += n;
    max -= n;
    gasto += n * i.cost;
    feito.push(`${n}x ${CATALOGO[c.offerId as Loja].find((p) => p.id === i.productId)?.nome} por R$ ${(n * i.cost).toFixed(2).replace(".", ",")}`);
  }
  return { gasto: centavos(gasto), feito };
}

/** Sorteio de chegadas: a média se mantém, mas o número varia. */
function chegadas(media: number, sorte: () => number) {
  const limite = Math.exp(-media);
  let n = 0;
  for (let p = sorte(); p > limite; p *= sorte()) n++;
  return n;
}

/** Uma leva de visitantes no instante `t`. Altera a loja e os itens recebidos. */
export function simularLeva(c: any, itens: Item[], equipe: any[], t: number, rodada: number, sorte: () => number = Math.random) {
  const loja = c.offerId as Loja;
  gerarContas(c, equipe, rodada);
  const ativa = new Map<string, any>(atrasadas(c, rodada).length ? [] : equipe.map((e) => [e.funcao, e]));
  const eventos: Evento[] = [];
  const quem = (e: any) => e.nome ?? FUNCOES[e.funcao as Funcao].nome;

  const comprador = ativa.get('comprador');
  if (comprador && sorte() < nivelDe(comprador).ritmo) {
    const { gasto, feito } = abastecer(c, itens, c.companyCash - (comprador.caixaMinimo ?? 0), comprador.estrategia, nivelDe(comprador).lote);
    if (gasto) {
      c.companyCash = centavos(c.companyCash - gasto);
      anotar(c, rodada, 'despesa', gasto);
      eventos.push({ t, msg: `Comprador ${quem(comprador)} comprou`, detalhes: feito });
    }
  }
  const repositor = ativa.get('repositor');
  if (repositor && sorte() < nivelDe(repositor).ritmo) {
    const feito = repor(itens, c, nivelDe(repositor).lote);
    if (feito.length) eventos.push({ t, msg: `Repositor ${quem(repositor)} repôs`, detalhes: feito });
  }

  // Mais movimento à tarde e menos de madrugada; a média do dia não muda.
  const agito = 1 + 0.5 * Math.sin((2 * Math.PI * (new Date(t).getHours() - 9)) / 24);
  const fator = BASE_VISITAS[loja] / 4;
  const origens = [
    { nome: '', media: BASE_VISITAS[loja] * (1 + 0.2 * ((c.nivelMostruario ?? 1) - 1)) },
    ...ativos(c, rodada).map((k) => {
      const s = CAMPANHAS.find((x) => x.id === k.id)!;
      return { nome: s.nome, media: s.visitas * fator };
    }),
  ];
  let total = 0;
  const vindos: string[] = [];
  for (const o of origens) {
    const n = chegadas((o.media * agito) / POR_DOIS_MIN, sorte);
    total += n;
    if (n && o.nome) vindos.push(`${n} por ${o.nome}`);
  }

  const vendedor = ativa.get('vendedor');
  const bonus = vendedor ? nivelDe(vendedor).venda : 1;
  const vendas = new Map<Item, { n: number; valor: number }>();
  const feedbacks: string[] = [];
  let compradores = 0, receita = 0, lucro = 0, unidades = 0;
  for (let v = 0; v < total; v++) {
    const vagas = itens.flatMap((i) => AREAS.filter((a) => (i.areas[a.id]?.qtd ?? 0) > 0).map((a) => ({ i, a })));
    let dado = sorte() * vagas.reduce((s, x) => s + x.a.peso, 0);
    const alvo = vagas.find((x) => (dado -= x.a.peso) < 0);
    const vaga = alvo && alvo.i.areas[alvo.a.id]!;
    const produto = alvo && CATALOGO[loja]?.find((p) => p.id === alvo.i.productId);
    if (!vaga || !produto) { feedbacks.push('Não encontrou produtos.'); continue; }
    if (sorte() >= chanceDeCompra(loja, vaga.margem, produto.estrelas) * bonus) { feedbacks.push('Não teve interesse pelos produtos.'); continue; }
    const n = Math.min(vaga.qtd, sorte() < 0.6 ? 2 : 1);
    const valor = precoVenda(alvo.i.cost, vaga.margem) * n;
    vaga.qtd -= n;
    (alvo.i as any).vendidos = ((alvo.i as any).vendidos ?? 0) + n;
    const soma = vendas.get(alvo.i) ?? { n: 0, valor: 0 };
    vendas.set(alvo.i, { n: soma.n + n, valor: soma.valor + valor });
    compradores++; unidades += n; receita += valor; lucro += valor - alvo.i.cost * n;
    feedbacks.push('Compra realizada.');
  }
  for (const [i, v] of vendas)
    eventos.push({ t, produto: i.productId, msg: `Venda de ${v.n}x ${CATALOGO[loja].find((p) => p.id === i.productId)!.nome} por R$ ${v.valor.toFixed(2).replace(".", ",")} à vista` });
  if (total) eventos.push({ t, msg: `${total === 1 ? '1 visitante entrou' : `${total} visitantes entraram`}${vindos.length ? ` (${vindos.join(', ')})` : ''}.`, detalhes: feedbacks.map((f, n) => `Visitante ${n + 1}: ${f}`) });

  c.companyCash = centavos(c.companyCash + receita);
  if (receita) anotar(c, rodada, 'receita', receita);
  const h = Math.floor(t / 3_600_000) * 3_600_000;
  const horas: Hora[] = (c.horas ??= []);
  let hora = horas.find((x) => x.h === h);
  if (!hora) horas.push((hora = { h, vendas: 0, receita: 0, lucro: 0, visitantes: 0, compradores: 0 }));
  hora.vendas += unidades; hora.visitantes += total; hora.compradores += compradores;
  hora.receita = centavos(hora.receita + receita); hora.lucro = centavos(hora.lucro + lucro);
  c.horas = horas.slice(-24);
  // `d` é a ordem de entrada na tela; o milissegundo extra deixa cada aviso único.
  eventos.forEach((e, n) => { e.d = n; e.t = t + n; });
  c.feed = [...eventos.reverse(), ...(c.feed ?? [])].slice(0, 100);
  return { visitantes: total, unidades, receita };
}

/** Processa tudo que aconteceu desde a última vez. */
export async function processarVendas(userId: string) {
  for (const d of await lista('companies', 'ownerId', userId)) {
    const c = { ...d.data() };
    const agora = Date.now();
    const visitas = Math.floor((agora - (c.lastSaleAt ?? agora)) / INTERVALO_VISITA);
    if (c.lastSaleAt && visitas < 1 && c.contas) continue;

    const itens = (await lista('inventory', 'companyId', d.id)).map((x) => normalizar(x.data(), x.id));
    const equipe = (await lista('employees', 'companyId', d.id)).map((x) => x.data());
    c.companyCash ??= 0;
    const rodada = getCurrentRound();
    const diasAtras = (t: number) => Math.round((new Date(agora).setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / DIA);
    const inicio = c.lastSaleAt ?? agora;
    const soma = { visitantes: 0, unidades: 0, receita: 0 };
    const primeira = Math.max(1, visitas - MAX_VISITAS + 1); // fora por mais de 24h: vale o período recente
    for (let v = primeira; v <= visitas; v++) {
      const t = inicio + v * INTERVALO_VISITA;
      const r = simularLeva(c, itens, equipe, t, Math.max(1, rodada - diasAtras(t)));
      soma.visitantes += r.visitantes; soma.unidades += r.unidades; soma.receita += r.receita;
    }
    // Ausência de 5 minutos ou mais vira um resumo.
    if (visitas * INTERVALO_VISITA >= 5 * 60_000 && soma.visitantes) {
      c.resumo = { t: agora, msg: `Enquanto você esteve fora: ${soma.visitantes} visitantes, ${soma.unidades} unidades vendidas e R$ ${soma.receita.toFixed(2).replace('.', ',')} em vendas.` };
    }
    gerarContas(c, equipe, rodada);
    c.lastSaleAt = inicio + visitas * INTERVALO_VISITA;
    delete c.paidAt;

    const batch = writeBatch(db);
    for (const { id, ...dados } of itens) batch.set(doc(db, 'inventory', id), dados);
    batch.set(d.ref, c);
    await batch.commit();
  }
}
