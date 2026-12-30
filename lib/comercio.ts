// Regras da loja: compra -> estoque -> áreas de venda -> venda automática, com equipe, contas e publicidade.
import { db, collection, doc, getDoc, getDocs, query, where, writeBatch, increment, setDoc } from '@/lib/localdb';
import { CATALOGO, MARGEM_SUGERIDA, type Loja, type Produto } from '@/lib/produtos';
import { getCurrentRound } from '@/lib/gameLoop';
import { comercioOffers, propertiesList } from '@/lib/gameData';
import { FUNCOES_MEDIDAS, SALARIO_APRENDIZ, aprender, avaliarRetorno, gerou, promovido, registrar, resumir, type Aprendizado, type Lote, type Motivo, type Sinal } from '@/lib/aprendizado';

export const CAPACIDADE = 150;
export const maxEquipe = (c: any) => 3 * (c.nivelEquipe ?? 1);
export const INTERVALO_VISITA = 20 * 1000;
const POR_DOIS_MIN = (2 * 60 * 1000) / INTERVALO_VISITA;
/** Limite de vendas processadas com o jogo fechado. O resumo avisa quando é atingido. */
export const LIMITE_OFFLINE_H = 24;
const MAX_VISITAS = (LIMITE_OFFLINE_H * 3_600_000) / INTERVALO_VISITA;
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
  { nome: 'Iniciante', estrelas: 2.5, custo: 1430, atributos: ['C', 'D', 'C', 'D'], lote: 60, convence: 0.12 },
  { nome: 'Intermediário', estrelas: 3.5, custo: 2700, atributos: ['B', 'B', 'C', 'B'], lote: 90, convence: 0.2 },
  { nome: 'Especialista', estrelas: 5, custo: 3600, atributos: ['A', 'A', 'A', 'A'], lote: 120, convence: 0.33 },
] as const;
export const ATRIBUTOS = ['Experiência', 'Trabalho em grupo', 'Profissionalismo', 'Comunicação'];
export const CANDIDATOS: Record<Funcao, string[]> = {
  comprador: ['Beto Souza', 'Carla Nunes', 'Ralph Lemes'],
  repositor: ['Duda Alves', 'Igor Matos', 'Ana Braga'],
  vendedor: ['Nico Prado', 'Lia Torres', 'Henrique Lima'],
  financeiro: ['Joana Reis', 'Paulo Dias', 'Marina Costa'],
  marketing: ['Theo Ramos', 'Bia Campos', 'Vitor Leal'],
  caixa: ['Sara Melo', 'Caio Pires', 'Rita Gomes'],
};
export const FUNCOES: Record<Funcao, { nome: string; faz: string }> = {
  comprador: { nome: 'Comprador', faz: 'Compra produtos para o estoque sozinho, respeitando o caixa mínimo.' },
  repositor: { nome: 'Repositor', faz: 'Repõe sozinho as áreas de venda, na ordem que você definir.' },
  vendedor: { nome: 'Vendedor', faz: 'Tenta convencer quem não se interessou pelos produtos.' },
  financeiro: { nome: 'Assistente Financeiro', faz: 'Paga as contas da rodada com 1 turno. Comande em Financeiro > Contas a pagar.' },
  marketing: { nome: 'Assistente de Marketing', faz: 'Contrata ou renova as publicidades escolhidas com 1 turno. Comande em Serviços.' },
  caixa: { nome: 'Operador de Caixa', faz: 'Libera vendas a prazo. Configure em Financeiro > Pagamento.' },
};
const COMUNS = { vendidos: 'Mais vendidos', qualidade: 'Maior qualidade', equilibrado: 'Equilibrados', menor: 'Menor preço', maior: 'Maior preço' };
export const ESTRATEGIAS_COMPRA = { ...COMUNS, escolhidos: 'Personalizado' };
export const ESTRATEGIAS_REPOSICAO = { ...COMUNS, ordem: 'Minha ordem' };
export type Reposicao = keyof typeof ESTRATEGIAS_REPOSICAO;
/** Comprador e repositor agem a cada 4 minutos; o nível define quantas unidades por vez. */
export const INTERVALO_FUNCIONARIO = 4 * 60 * 1000;

export interface Funcoes {
  comprador: { estrategia: Estrategia; caixaMinimo: number; produtos: string[] };
  repositor: Partial<Record<AreaId, { estrategia: Reposicao; ordem: string[] }>> & { margens?: Record<string, number> };
  marketing: { campanhas: string[]; prazo: number };
}
/** Ajustes de cada função. Ficam na loja, então sobrevivem à demissão. */
export function ajustes(c: any, equipe: any[] = []): Funcoes {
  const antigo = equipe.find((e) => e.funcao === 'comprador'); // v1.4 guardava no funcionário
  return {
    comprador: { estrategia: antigo?.estrategia ?? 'vendidos', caixaMinimo: antigo?.caixaMinimo ?? 1000, produtos: [], ...c.funcoes?.comprador },
    repositor: c.funcoes?.repositor ?? {},
    marketing: { campanhas: [], prazo: 1, ...c.funcoes?.marketing },
  };
}

/** Produtos de uma área na ordem definida pelo jogador; os novos vão para o fim. */
export function ordenados(itens: Item[], area: AreaId, ordem: string[] = []) {
  const pos = (i: Item) => (ordem.indexOf(i.productId) + 1) || ordem.length + 1;
  return itens.filter((i) => i.areas[area]).sort((a, b) => pos(a) - pos(b));
}

export interface Boleto { venda: string; d: string; v: number; risco: number; atrasado?: boolean }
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
  /** Margem do produto, guardada mesmo fora do mostruário. */
  margem?: number;
}
export interface Avaliacao {
  t: number; visitante: string; comprou: boolean; produto?: string;
  gostou: string; naoGostou: string; faltou: string; motivo?: string;
}
export type Funcao = 'comprador' | 'repositor' | 'vendedor' | 'financeiro' | 'marketing' | 'caixa';
export type Estrategia = keyof typeof ESTRATEGIAS_COMPRA;

const centavos = (v: number) => Math.round(v * 100) / 100;
const reais = (v: number) => `R$ ${v.toFixed(2).replace('.', ',')}`;
export const precoVenda = (custo: number, margem: number) => centavos((custo * (100 + margem)) / 100);
export const naLoja = (i: Item) => Object.values(i.areas ?? {}).reduce((a, v) => a + (v?.qtd ?? 0), 0);
export const naArea = (itens: Item[], area: AreaId) => itens.reduce((a, i) => a + (i.areas?.[area]?.qtd ?? 0), 0);
export const noEstoque = (itens: Item[]) => itens.reduce((a, i) => a + i.stock, 0);

export const margemDe = (areas: Item['areas']): number | undefined => AREAS.map((a) => areas[a.id]?.margem).find((m) => m !== undefined);
const comMargem = (areas: Item['areas'], margem = 0): Item['areas'] =>
  Object.fromEntries(Object.entries(areas).map(([id, v]) => [id, { ...v!, margem }]));

/** Só o que tem unidades expostas aparece nas listagens do mostruário. */
export const expostos = (itens: Item[], area: AreaId, ordem?: string[]) => ordenados(itens, area, ordem).filter((i) => i.areas[area]!.qtd > 0);

/** Converte o mostruário único da v1.1 para a área "centro". */
export function normalizar(d: any, id: string): Item {
  const { shelf, margin, ...resto } = d;
  const areas = d.areas ?? (shelf > 0 ? { centro: { qtd: shelf, alvo: shelf, margem: margin ?? 0 } } : {});
  // A margem é do produto: lojas antigas com margens diferentes adotam a do primeiro cômodo.
  return { ...resto, id, areas: comMargem(areas, margemDe(areas)) };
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
export const salarioDe = (c: any, e: any): number => (FUNCOES_MEDIDAS.includes(e.funcao) && !promovido(c, e.funcao) ? SALARIO_APRENDIZ : nivelDe(e).custo);
export const capEstoque = (c: any) => CAPACIDADE * (c.nivelEstoque ?? 1);
export const capArea = (c: any, area: AreaId) => AREAS.find((a) => a.id === area)!.cap * (c.nivelMostruario ?? 1);
export const custoAmpliar = (c: any, nivel: number) => (comercioOffers.find((o) => o.id === c.offerId)?.basePrice ?? 0) * nivel;
export const atrasadas = (c: any, rodada: number): Conta[] => (c.contas ?? []).filter((x: Conta) => x.vence < rodada);
export const ativos = (c: any, rodada: number): Contrato[] => (c.contratos ?? []).filter((k: Contrato) => rodada < k.inicio + k.prazo);
/** Valor do negócio: fundação + imóvel + ampliações. */
export function patrimonioDe(c: any) {
  let v = (comercioOffers.find((o) => o.id === c.offerId)?.basePrice ?? 0) + (propertiesList.find((p) => p.id === c.imovelId)?.priceValue ?? 0);
  for (const nivel of [c.nivelEstoque ?? 1, c.nivelMostruario ?? 1, c.nivelEquipe ?? 1]) for (let n = 1; n < nivel; n++) v += custoAmpliar(c, n);
  return v;
}

function anotar(c: any, rodada: number, campo: 'receita' | 'despesa', valor: number) {
  const fluxo: Fluxo = (c.fluxo ??= {});
  const r = (fluxo[rodada] ??= { receita: 0, despesa: 0 });
  r[campo] = centavos(r[campo] + valor);
  for (const k of Object.keys(fluxo)) if (Number(k) < rodada - 9) delete fluxo[k];
}

/** O salário vigente vale para toda conta em aberto que ainda não venceu; vencidas e pagas não mudam. */
export function sincronizarSalarios(c: any, equipe: any[], rodada: number) {
  let mudou = false;
  for (const e of equipe)
    for (const x of (c.contas ?? []) as Conta[])
      if (x.id.startsWith(`sal_${e.funcao}_`) && x.vence >= rodada && x.valor !== salarioDe(c, e)) {
        x.valor = salarioDe(c, e);
        mudou = true;
      }
  return mudou;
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
    if (!parada) for (const e of equipe) criar(`sal_${e.funcao}_${r}`, `Salário + encargos de ${e.nome ?? FUNCOES[e.funcao as Funcao].nome}`, salarioDe(c, e), r);
  }
  sincronizarSalarios(c, equipe, rodada);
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
  batch.update(doc(db, 'inventory', item.id), { margem, areas: comMargem(areas, margem), stock: item.stock + antes - qtd });
  await batch.commit();
}

/** Ajusta a margem de um produto sem mexer no mostruário. */
export async function ajustarMargem(userId: string, item: Item, margem: number) {
  const batch = await operar(userId, item.companyId, () => 0);
  batch.update(doc(db, 'inventory', item.id), { margem, areas: comMargem(item.areas, margem) });
  await batch.commit();
}

/** O primeiro salário é pago na contratação; os próximos viram contas a pagar. */
export async function contratar(userId: string, companyId: string, funcao: Funcao, nivel: number) {
  const nome = CANDIDATOS[funcao][nivel];
  const novo = { companyId, ownerId: userId, funcao, nivel, nome };
  const batch = await operar(userId, companyId, (c, rodada, equipe) => {
    if (equipe.some((e) => e.funcao === funcao)) throw new Error('Essa função já está ocupada.');
    if (equipe.length >= maxEquipe(c)) throw new Error('Sem vaga. Amplie Funcionários em Estrutura.');
    c.pagas = c.pagas.filter((id: string) => !id.startsWith(`sal_${funcao}_`));
    gerarContas(c, [...equipe, novo], rodada);
    if (c.retorno) delete c.retorno[funcao];
    return salarioDe(c, novo);
  });
  batch.set(doc(db, 'employees', `${companyId}_${funcao}`), novo);
  await batch.commit();
}

/** Demitir não gasta turno; salários ainda não vencidos são cancelados. */
export async function demitir(id: string) {
  const e = await ler('employees', id);
  const c = { ...(await ler('companies', e.companyId)) };
  const rodada = getCurrentRound();
  if (e.funcao === 'comprador') c.funcoes = { ...c.funcoes, comprador: ajustes(c, [e]).comprador };
  c.contas = (c.contas ?? []).filter((x: Conta) => !(x.id.startsWith(`sal_${e.funcao}_`) && x.vence > rodada));
  if (c.retorno) delete c.retorno[e.funcao];
  const batch = writeBatch(db);
  batch.set(doc(db, 'companies', e.companyId), c);
  batch.delete(doc(db, 'employees', id));
  await batch.commit();
}

/** Muda um ajuste de função. Não gasta turno. */
export async function ajustar<K extends keyof Funcoes>(companyId: string, funcao: K, valor: Funcoes[K]) {
  const c = await ler('companies', companyId);
  await setDoc(doc(db, 'companies', companyId), { ...c, funcoes: { ...c.funcoes, [funcao]: valor } });
}

export async function configurarPrazo(companyId: string, aPrazo: boolean) {
  const c = await ler('companies', companyId);
  await setDoc(doc(db, 'companies', companyId), { ...c, aPrazo });
}

/** Regras das vendas a prazo. Não gasta turno. */
export interface Prazo {
  dinheiro: boolean; debito: boolean; credito: boolean; parcCartao: boolean; boleto: boolean;
  taxaDebito: number; taxaCredito: number; taxaParcelado: number; taxaAntecipa: number; taxaPorParcela: number; juros: number; parcelas: number; minima: number; entrada: number;
  limite: number; analise: 'rigorosa' | 'todos'; antecipar: boolean; pix: boolean; descontoPix: number;
}
export const regrasPrazo = (c: any): Prazo => {
  // Antes da v1.8: `meio`, `cartaoVista` e `credito` guardava a análise de crédito.
  const { meio = 'ambos', cartaoVista = true, credito, ...salvo } = c.prazo ?? {};
  const antigo = typeof credito === 'string';
  return {
    dinheiro: true, pix: true, debito: cartaoVista, credito: antigo || credito === undefined ? cartaoVista : credito,
    parcCartao: meio !== 'crediario', boleto: meio !== 'cartao',
    taxaDebito: 1.5, taxaCredito: 2.5, taxaParcelado: 2, taxaAntecipa: 1, taxaPorParcela: 0.5,
    juros: 0, parcelas: 1, minima: 0, entrada: 0, limite: 40, analise: antigo ? credito : 'rigorosa',
    antecipar: false, descontoPix: 0, ...salvo,
  };
};
/** Taxa (%) da maquininha numa venda parcelada no cartão. */
export const taxaCartao = (r: Prazo, parcelas = r.parcelas) => r.taxaParcelado + (r.antecipar ? r.taxaAntecipa + r.taxaPorParcela * (parcelas - 1) : 0);
/** Vendas a prazo liberadas além do teto, para a primeira venda da rodada não travar. */
export const FOLGA_TETO = 50;
export async function configurarRegras(companyId: string, regras: Partial<Prazo>) {
  const c = await ler('companies', companyId);
  await setDoc(doc(db, 'companies', companyId), { ...c, prazo: { ...regrasPrazo(c), ...regras } });
}

const exigir = (equipe: any[], funcao: Funcao) => {
  if (!equipe.some((e) => e.funcao === funcao)) throw new Error(`Contrate um ${FUNCOES[funcao].nome}.`);
};

/** Assistente Financeiro: paga de uma vez o que vence até a próxima rodada, por 1 turno. */
export async function pagarTudo(userId: string, companyId: string) {
  const batch = await operar(userId, companyId, (c, rodada, equipe) => {
    exigir(equipe, 'financeiro');
    const alvo: Conta[] = c.contas.filter((x: Conta) => x.vence <= rodada + 1);
    if (!alvo.length) throw new Error('Não há contas para pagar agora.');
    c.contas = c.contas.filter((x: Conta) => !alvo.includes(x));
    c.pagas = [...c.pagas, ...alvo.map((x) => x.id)];
    return centavos(alvo.reduce((a, x) => a + x.valor, 0));
  });
  await batch.commit();
}

/** Assistente de Marketing: contrata o que falta e renova o que acaba nesta rodada, por 1 turno. */
export async function cuidarPublicidade(userId: string, companyId: string) {
  const batch = await operar(userId, companyId, (c, rodada, equipe) => {
    exigir(equipe, 'marketing');
    const { campanhas, prazo } = ajustes(c).marketing;
    c.contratos = ativos(c, rodada);
    let custo = 0;
    for (const id of campanhas) {
      const s = CAMPANHAS.find((x) => x.id === id)!;
      let k: Contrato | undefined = c.contratos.find((x: Contrato) => x.id === id);
      const renova = k && k.inicio + k.prazo - 1 === rodada;
      if (k && !renova) continue;
      const base = k ? k.inicio + k.prazo : rodada;
      if (k) k.prazo += prazo;
      else c.contratos.push({ id, inicio: rodada, prazo });
      for (let n = 1; n <= prazo; n++) c.contas.push({ id: `${id}${renova ? 'r' : ''}${n}_${base + n}`, desc: `${s.nome} (parcela ${n} de ${prazo})`, valor: s.parcela, vence: base + n });
      custo += s.sinal;
    }
    if (!custo) throw new Error('Nada a contratar. Escolha as campanhas em Funções.');
    return custo;
  });
  await batch.commit();
}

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

export async function ampliar(userId: string, companyId: string, campo: 'nivelEstoque' | 'nivelMostruario' | 'nivelEquipe') {
  const batch = await operar(userId, companyId, (c) => {
    const nivel = c[campo] ?? 1;
    if (nivel >= 3) throw new Error('Nível máximo.');
    c[campo] = nivel + 1;
    return custoAmpliar(c, nivel);
  });
  await batch.commit();
}

/** Pagar uma conta por vez não gasta turno. */
export async function pagarConta(companyId: string, id: string) {
  const c = { ...(await ler('companies', companyId)) };
  const x: Conta | undefined = (c.contas ?? []).find((y: Conta) => y.id === id);
  if (!x) return;
  if (x.valor > (c.companyCash ?? 0)) throw new Error('Caixa da empresa insuficiente.');
  c.companyCash = centavos(c.companyCash - x.valor);
  c.contas = c.contas.filter((y: Conta) => y.id !== id);
  c.pagas = [...(c.pagas ?? []), id];
  anotar(c, getCurrentRound(), 'despesa', x.valor);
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

const doCatalogo = (c: any, i: Item) => CATALOGO[c.offerId as Loja].find((p) => p.id === i.productId)!;

/** Quanto maior, maior a prioridade. Estratégia antiga ou desconhecida não muda a ordem. */
function nota(estrategia: string, p: Produto, vendidos = 0) {
  if (estrategia === 'vendidos') return vendidos;
  if (estrategia === 'qualidade') return p.estrelas;
  if (estrategia === 'equilibrado') return p.estrelas / p.custo;
  if (estrategia === 'menor') return -p.custo;
  return estrategia === 'maior' ? p.custo : 0;
}

/** A margem fixada no Repositor prevalece sobre a do mostruário. */
function fixarMargens(c: any, itens: Item[]) {
  const margens = ajustes(c).repositor.margens ?? {};
  for (const i of itens)
    if (margens[i.productId] !== undefined) for (const v of Object.values(i.areas)) v!.margem = margens[i.productId];
}

function repor(itens: Item[], c: any, max: number) {
  const sabe = (c.aprendizado as Aprendizado | undefined)?.repositor;
  const feito: string[] = [];
  const cfg = ajustes(c).repositor;
  // Áreas bem avaliadas são abastecidas primeiro, com os produtos mais procurados.
  for (const { id, nome } of [...AREAS].sort((a, b) => (sabe?.areas[b.id] ?? 0) - (sabe?.areas[a.id] ?? 0))) {
    const { estrategia = 'ordem', ordem = [] } = cfg[id] ?? {};
    const peso = (i: any) => nota(estrategia, doCatalogo(c, i), i.vendidos);
    for (const i of ordenados(itens, id, ordem).sort((a, b) => (sabe?.produtos[b.productId] ?? 0) - (sabe?.produtos[a.productId] ?? 0) || peso(b) - peso(a))) {
      const vaga = i.areas[id]!;
      const n = Math.max(0, Math.min(vaga.alvo - vaga.qtd, i.stock, capArea(c, id) - naArea(itens, id), max));
      if (!n) continue;
      vaga.qtd += n;
      i.stock -= n;
      (i as any).reposto = ((i as any).reposto ?? 0) + n;
      max -= n;
      feito.push(`${n}x ${doCatalogo(c, i).nome} em ${nome}`);
    }
  }
  return feito;
}

/** Compra o que está acabando. Os 3 primeiros do mercado na estratégia têm prioridade. */
function abastecer(c: any, itens: Item[], caixa: number, cfg: Funcoes['comprador'], max: number, dono: { companyId: string; ownerId: string }) {
  const catalogo = CATALOGO[c.offerId as Loja];
  const vendidos = (id: string) => (itens.find((i) => i.productId === id) as any)?.vendidos ?? 0;
  const peso = (id: string) => nota(cfg.estrategia, catalogo.find((p) => p.id === id)!, vendidos(id));
  const melhores = cfg.estrategia === 'escolhidos'
    ? cfg.produtos
    : catalogo.map((p) => p.id).filter((id) => cfg.estrategia !== 'vendidos' || vendidos(id)).sort((a, b) => peso(b) - peso(a)).slice(0, 3);
  const expostos = cfg.estrategia === 'escolhidos' ? [] : itens.filter((i) => Object.keys(i.areas).length).map((i) => i.productId);
  let fila = [...melhores, ...expostos.filter((id) => !melhores.includes(id)).sort((a, b) => peso(b) - peso(a))];
  const sabe = (c.aprendizado as Aprendizado | undefined)?.comprador?.produtos;
  if (sabe && cfg.estrategia !== 'escolhidos') {
    const pontos = (id: string) => sabe[id] ?? 0;
    const pedidos = catalogo.map((p) => p.id).filter((id) => pontos(id) > 0).sort((a, b) => pontos(b) - pontos(a)).slice(0, 3);
    fila = [...pedidos, ...fila.filter((id) => !pedidos.includes(id) && pontos(id) >= 0)];
  }
  let gasto = 0;
  const feito: string[] = [];
  for (const id of fila) {
    const p = catalogo.find((x) => x.id === id)!;
    let i = itens.find((x) => x.productId === id);
    if ((i?.stock ?? 0) >= 15) continue;
    const n = Math.min(30, max, capEstoque(c) - noEstoque(itens), Math.floor((caixa - gasto) / (i?.cost ?? p.custo)));
    if (n <= 0) continue;
    if (!i) itens.push((i = { companyId: dono.companyId, ownerId: dono.ownerId, id: `${dono.companyId}_${id}`, productId: id, cost: p.custo, stock: 0, areas: {} }));
    i.stock += n;
    (i as any).comprado = ((i as any).comprado ?? 0) + n;
    max -= n;
    gasto += n * i.cost;
    feito.push(`${n}x ${p.nome} por R$ ${(n * i.cost).toFixed(2).replace('.', ',')}`);
  }
  return { gasto: centavos(gasto), feito };
}

/** Leva os produtos mais procurados para a melhor área, trocando com o menos procurado se preciso. */
export function reorganizar(c: any, itens: Item[], nivel: number) {
  const sabe = (c.aprendizado as Aprendizado | undefined)?.repositor;
  if (!sabe) return [];
  const atrai = (a: (typeof AREAS)[number]) => a.peso * (1 + (sabe.areas[a.id] ?? 0));
  const melhor = [...AREAS].sort((a, b) => atrai(b) - atrai(a))[0];
  const nota = (i: Item) => sabe.produtos[i.productId] ?? 0;
  const feito: string[] = [];
  const fora = itens.filter((i) => nota(i) > 0 && !i.areas[melhor.id] && naLoja(i) > 0).sort((a, b) => nota(b) - nota(a));
  for (const i of fora.slice(0, nivel + 1)) {
    const de = AREAS.find((a) => (i.areas[a.id]?.qtd ?? 0) > 0)!.id;
    const vaga = i.areas[de]!;
    const nome = CATALOGO[c.offerId as Loja].find((p) => p.id === i.productId)!.nome;
    if (capArea(c, melhor.id) - naArea(itens, melhor.id) < vaga.qtd) {
      const pior = itens.filter((x) => x.areas[melhor.id] && !x.areas[de] && nota(x) < nota(i)).sort((a, b) => nota(a) - nota(b))[0];
      if (!pior) continue;
      const outra = pior.areas[melhor.id]!;
      if (naArea(itens, melhor.id) - outra.qtd + vaga.qtd > capArea(c, melhor.id) || naArea(itens, de) - vaga.qtd + outra.qtd > capArea(c, de)) continue;
      pior.areas[de] = outra;
      delete pior.areas[melhor.id];
    }
    i.areas[melhor.id] = vaga;
    delete i.areas[de];
    feito.push(`${nome} foi para ${melhor.nome}`);
  }
  return feito;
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
  const salarios = new Map(equipe.map((e) => [e.funcao, salarioDe(c, e)]));
  const avisos = avaliarRetorno(c, rodada, equipe, (e) => nivelDe(e).custo);
  sincronizarSalarios(c, equipe, rodada);
  for (const a of avisos.filter((x) => x.tipo === 'alerta')) {
    const nome = FUNCOES[a.funcao as Funcao].nome;
    eventos.push({ t, msg: `⚠️ ${nome} rendeu menos que o salário: manter, trocar ou demitir?`,
      detalhes: [`Gerou na rodada: ${reais(a.valor)}`, `Salário comparado: ${reais(a.salario)}`, 'Decida em Funcionários.'] });
  }
  for (const e of equipe) {
    const antes = salarios.get(e.funcao)!;
    const depois = salarioDe(c, e);
    if (antes === depois) continue;
    const msg = `💰 Salário de ${e.nome ?? FUNCOES[e.funcao as Funcao].nome} (${FUNCOES[e.funcao as Funcao].nome}): ${reais(antes)} → ${reais(depois)}`;
    eventos.push({ t, msg, detalhes: [depois < antes ? 'Reduzido automaticamente: o retorno ficou abaixo do salário.' : 'Aumento: retorno consistente.', 'Vale para as contas que ainda não venceram.'] });
    (c.mudancasSalario ??= []).push(msg);
  }
  const quem = (e: any) => e.nome ?? FUNCOES[e.funcao as Funcao].nome;

  // O relógio só reinicia quando o funcionário faz algo; sem trabalho, ele segue de prontidão.
  const ultimos = (c.ultimos ??= {});
  const naHora = (f: Funcao) => t - (ultimos[f] ?? -Infinity) >= INTERVALO_FUNCIONARIO;
  const comprador = ativa.get('comprador');
  if (comprador && naHora('comprador')) {
    const cfg = ajustes(c, equipe).comprador;
    const { gasto, feito } = abastecer(c, itens, c.companyCash - cfg.caixaMinimo, cfg, nivelDe(comprador).lote, comprador);
    if (gasto) {
      ultimos.comprador = t;
      c.companyCash = centavos(c.companyCash - gasto);
      anotar(c, rodada, 'despesa', gasto);
      eventos.push({ t, msg: `Comprador ${quem(comprador)} comprou`, detalhes: feito });
    }
  }
  const repositor = ativa.get('repositor');
  if (repositor) fixarMargens(c, itens);
  if (repositor && naHora('repositor')) {
    const feito = repor(itens, c, nivelDe(repositor).lote);
    if (feito.length) {
      ultimos.repositor = t;
      eventos.push({ t, msg: `Repositor ${quem(repositor)} repôs`, detalhes: feito });
    }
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
  // Vendas a prazo só existem com Operador de Caixa ativo; ele recebe o que venceu.
  const operador = ativa.get('caixa');
  const prazo = !!(operador && c.aPrazo && (regrasPrazo(c).parcCartao || regrasPrazo(c).boleto));
  const regras = regrasPrazo(c);
  // Extra de movimento e de procura pelo parcelamento; o acréscimo afasta um pouco.
  const acrescimo = regras.juros + (regras.parcCartao && !regras.boleto ? taxaCartao(regras) : 0);
  const atracao = 1 + Math.max(0, 0.08 + 0.02 * regras.parcelas - 0.006 * acrescimo);
  const procura = Math.min(0.75, Math.max(0.05, 0.32 + 0.08 * regras.parcelas - 0.02 * acrescimo - regras.entrada / 500));
  if (c.doPrazo?.rodada !== rodada) c.doPrazo = { rodada, total: 0, prazo: 0 };
  // O que já venceu entra no caixa mesmo sem funcionário ou com contas atrasadas.
  const vencidas = (c.receber ?? []).filter((x: any) => x.vence <= rodada);
  let recebido = 0;
  if (vencidas.length) {
    c.receber = c.receber.filter((x: any) => !vencidas.includes(x));
    const pagos: string[] = [];
    const perdidos = new Set<string>();
    const atrasos: Boleto[] = [];
    for (const x of vencidas) {
      const boletos: Boleto[] = x.boletos ?? [];
      const certo = x.valor - boletos.reduce((a, k) => a + k.v, 0);
      if (certo > 0.005) {
        recebido += certo;
        pagos.push(...(x.itens ?? (boletos.length ? [] : [`Saldo anterior: ${reais(certo)}`])));
      }
      for (const k of boletos) {
        // O calote só aparece no vencimento e derruba as parcelas seguintes da mesma venda.
        const dado = perdidos.has(k.venda) ? 0 : sorte();
        if (dado < k.risco) {
          perdidos.add(k.venda);
          c.calotes = centavos((c.calotes ?? 0) + k.v);
          eventos.push({ t, msg: `⚠️ Calote: ${k.d} não foi paga (${reais(k.v)})` });
        } else if (!k.atrasado && dado < k.risco + 0.08) {
          atrasos.push({ ...k, v: centavos(k.v * 1.02), risco: k.risco * 3, atrasado: true });
          eventos.push({ t, msg: `⏳ Atraso: ${k.d} (${reais(k.v)}) ficou para a próxima rodada, com 2% de multa` });
        } else {
          recebido += k.v;
          pagos.push(`${k.d}${k.atrasado ? ', paga com atraso' : ''}: ${reais(k.v)}`);
        }
      }
    }
    // Parcelas futuras de quem deu calote também se perdem.
    for (const x of c.receber) {
      for (const k of (x.boletos ?? []).filter((k: Boleto) => perdidos.has(k.venda))) {
        x.valor = centavos(x.valor - k.v);
        c.calotes = centavos((c.calotes ?? 0) + k.v);
      }
      if (x.boletos) x.boletos = x.boletos.filter((k: Boleto) => !perdidos.has(k.venda));
    }
    c.receber = c.receber.filter((x: any) => x.valor > 0.005);
    for (const k of atrasos) {
      let conta = c.receber.find((x: any) => x.vence === rodada + 1);
      if (!conta) c.receber.push((conta = { vence: rodada + 1, valor: 0, itens: [] }));
      conta.valor = centavos(conta.valor + k.v);
      (conta.boletos ??= []).push(k);
    }
    c.receber.sort((a: any, b: any) => a.vence - b.vence);
    recebido = centavos(recebido);
    if (recebido) eventos.push({ t, msg: `Recebido ${reais(recebido)} de vendas a prazo`, detalhes: pagos });
  }
  const aReceber = new Map<number, { valor: number; itens: string[]; boletos: Boleto[] }>();
  let fiado = 0, avista = 0, bruto = 0;
  const feedbacks: string[] = [];
  const avaliacoes: Avaliacao[] = [];
  // O que o visitante sentiu falta: primeiro o que esgotou, depois o que a loja não expõe.
  const sinais: Sinal[] = [];
  const faltando = (v: number) => {
    const tem = new Set(itens.filter((i) => naLoja(i) > 0).map((i) => i.productId));
    const esgotados = itens.filter((i) => Object.keys(i.areas).length && !tem.has(i.productId)).map((i) => i.productId);
    const fora = esgotados.length ? esgotados : (CATALOGO[loja] ?? []).map((p) => p.id).filter((id) => !tem.has(id));
    const id = fora[v % fora.length];
    const nome = CATALOGO[loja]?.find((p) => p.id === id)?.nome;
    return { id: esgotados.includes(id) ? id : undefined, texto: nome ? `Sentiu falta de ${nome} no mostruário.` : 'Nada: encontrou o que queria ver.' };
  };
  let compradores = 0, receita = 0, lucro = 0, unidades = 0;
  for (let v = 0; v < total; v++) {
    const vagas = itens.flatMap((i) => AREAS.filter((a) => (i.areas[a.id]?.qtd ?? 0) > 0).map((a) => ({ i, a })));
    let dado = sorte() * vagas.reduce((s, x) => s + x.a.peso, 0);
    const alvo = vagas.find((x) => (dado -= x.a.peso) < 0);
    const vaga = alvo && alvo.i.areas[alvo.a.id]!;
    const produto = alvo && CATALOGO[loja]?.find((p) => p.id === alvo.i.productId);
    const visitante = `Visitante ${v + 1}`;
    const avaliar = (a: Omit<Avaliacao, 't' | 'visitante' | 'faltou'> & { faltou?: string }, sinal: Omit<Sinal, 'comprou' | 'produto'> = {}) => {
      const f = faltando(v);
      avaliacoes.push({ t, visitante, faltou: f.texto, ...a });
      sinais.push({ comprou: a.comprou, produto: a.produto, faltou: f.id, ...sinal });
    };
    if (!vaga || !produto) {
      feedbacks.push('Não encontrou produtos.');
      avaliar({ comprou: false, gostou: 'Nada em especial.', naoGostou: 'O mostruário estava vazio.', motivo: 'Não havia nenhum produto exposto.' }, { motivo: 'falta' });
      continue;
    }
    const [minima, maxima] = MARGEM_SUGERIDA[loja];
    const preco = precoVenda(alvo.i.cost, vaga.margem);
    const caro = vaga.margem > maxima;
    const onde = AREAS.find((a) => a.id === alvo.a.id)!.nome;
    let convencido = false;
    if (sorte() >= chanceDeCompra(loja, vaga.margem, produto.estrelas) * (prazo ? atracao : 1)) {
      convencido = !!vendedor && sorte() < nivelDe(vendedor).convence;
      if (!convencido) {
        feedbacks.push('Não teve interesse pelos produtos.');
        const motivo = caro ? `${produto.nome} estava caro: ${reais(preco)}, com margem de ${vaga.margem}% (sugerida até ${maxima}%).`
          : vaga.margem > (minima + maxima) / 2 ? `Achou ${reais(preco)} um pouco caro por ${produto.nome}.`
          : produto.estrelas < 3.5 ? `Não gostou da qualidade de ${produto.nome} (★ ${produto.estrelas}).`
          : `Olhou ${produto.nome}, mas não decidiu levar.`;
        const tipo: Motivo = caro || vaga.margem > (minima + maxima) / 2 ? 'preço' : 'não gostou';
        avaliar({ comprou: false, produto: produto.id, gostou: caro ? `Viu ${produto.nome} em ${onde}.` : `O preço de ${produto.nome} e a exposição em ${onde}.`, naoGostou: motivo, motivo }, { motivo: tipo, critica: tipo, area: alvo.a.id });
        continue;
      }
    }
    const n = Math.min(vaga.qtd, sorte() < 0.6 ? 2 : 1);
    const cheio = precoVenda(alvo.i.cost, vaga.margem) * n;
    const item = `${n}x ${produto.nome}`;
    const desistir = (motivo: string) => {
      feedbacks.push(`Cancelou a compra de ${item} (${reais(cheio)}): ${motivo}.`);
      avaliar({ comprou: false, produto: produto.id, gostou: `Gostou de ${produto.nome} (★ ${produto.estrelas}).`, naoGostou: `Não conseguiu pagar como queria: ${motivo}.`, motivo: `Desistiu no caixa: ${motivo}.` }, { motivo: 'pagamento' });
      eventos.push({ t, produto: alvo.i.productId, msg: `❌ ${visitante} cancelou ${item} (${reais(cheio)})`, detalhes: [`Motivo: ${motivo}.`, 'O produto continua na loja.'] });
    };

    // Quem quer parcelar passa pela parcela mínima, pelo teto e pela análise de crédito.
    const financiado = cheio * (1 - regras.entrada / 100);
    const parcelas = regras.minima ? Math.min(regras.parcelas, Math.floor(financiado / regras.minima)) : regras.parcelas;
    let depois = prazo && sorte() < procura;
    let recusa = '';
    const noCartao = depois && regras.parcCartao && (!regras.boleto || sorte() < 0.6);
    if (depois) {
      let chance = 0;
      if (parcelas < 1) [recusa, chance] = [`valor abaixo da parcela mínima de ${reais(regras.minima)}`, 0.2];
      else if (c.doPrazo.prazo + cheio > ((c.doPrazo.total + cheio) * regras.limite) / 100 + FOLGA_TETO) [recusa, chance] = [`teto de ${regras.limite}% de vendas a prazo atingido`, 0.2];
      else if (!noCartao && regras.analise === 'rigorosa' && sorte() >= 0.7) [recusa, chance] = ['crédito não aprovado', 0.4];
      if (recusa) {
        depois = false;
        if (sorte() < chance) { desistir(recusa); continue; }
      }
    }
    let forma = '', valor = cheio, taxaVista = 0;
    if (!depois) {
      const escolha = sorte();
      const pix = 0.5 + regras.descontoPix * 0.02;
      const quer = escolha < pix ? 'Pix' : escolha < pix + 0.15 ? 'Débito' : escolha < pix + 0.3 ? 'Crédito à vista' : 'Dinheiro';
      const aceitas = { Dinheiro: regras.dinheiro, Pix: regras.pix, 'Débito': regras.debito, 'Crédito à vista': regras.credito };
      const outra = (Object.keys(aceitas) as (keyof typeof aceitas)[]).find((f) => aceitas[f]);
      if (!outra) { desistir('a loja não aceita pagamento à vista'); continue; }
      if (!aceitas[quer] && sorte() < 0.15) { desistir(`a loja não aceita ${quer}`); continue; }
      forma = aceitas[quer] ? quer : outra;
      if (forma === 'Pix') valor = centavos(cheio * (1 - regras.descontoPix / 100));
      taxaVista = forma === 'Débito' ? regras.taxaDebito : forma === 'Crédito à vista' ? regras.taxaCredito : 0;
      // Quanto maior a taxa cobrada, mais cliente muda de forma ou desiste.
      if (taxaVista && sorte() < taxaVista / 50) {
        const semTaxa = regras.pix ? 'Pix' : regras.dinheiro ? 'Dinheiro' : '';
        if (!semTaxa) { desistir(`achou alta a taxa de ${taxaVista}% no cartão`); continue; }
        forma = semTaxa; taxaVista = 0;
        if (forma === 'Pix') valor = centavos(cheio * (1 - regras.descontoPix / 100));
      }
    }

    const faltouUnidade = n === 1 && vaga.qtd === 1;
    vaga.qtd -= n;
    (alvo.i as any).vendidos = ((alvo.i as any).vendidos ?? 0) + n;
    compradores++; unidades += n; receita += valor; bruto += valor; lucro += valor - alvo.i.cost * n;
    c.doPrazo.total += cheio;
    const detalhes = [`Produto: ${item}`, `Preço unitário: ${reais(cheio / n)}`, `Total (${n}x): ${reais(cheio)}`];
    if (depois) {
      c.doPrazo.prazo += cheio;
      fiado += valor;
      const entrada = valor - financiado;
      const pct = regras.juros;
      const taxaPct = noCartao ? taxaCartao(regras, parcelas) : 0;
      const juros = (financiado * pct) / 100;
      // A taxa é cobrada do cliente e fica com a loja.
      const taxa = (financiado * taxaPct) / 100;
      const liquido = financiado + juros + taxa;
      const parcela = liquido / parcelas;
      avista += entrada;
      receita += juros + taxa; lucro += juros + taxa;
      forma = `${noCartao ? 'Cartão de crédito' : 'Crediário / boleto'} ${parcelas}x de ${reais(parcela)}`;
      if (entrada) detalhes.push(`Entrada: ${reais(entrada)}`);
      if (juros) detalhes.push(`Acréscimo de ${pct.toLocaleString('pt-BR')}%: ${reais(juros)}`);
      if (taxa) detalhes.push(`Taxa da maquininha (${taxaPct.toLocaleString('pt-BR')}%) paga pelo cliente: ${reais(taxa)}`);
      if (noCartao && regras.antecipar) {
        avista += liquido;
        detalhes.push(`Antecipado: ${reais(liquido)} entrou no caixa agora.`);
      } else for (let k = 1; k <= parcelas; k++) {
        const conta = aReceber.get(rodada + k) ?? { valor: 0, itens: [], boletos: [] };
        const v = centavos(liquido / parcelas);
        const d = `Parcela ${k}/${parcelas} de ${item} (${noCartao ? 'cartão' : 'boleto'})`;
        conta.valor += v;
        if (noCartao) conta.itens.push(`${d}: ${reais(v)}`);
        else conta.boletos.push({ venda: `${t}_${visitante}`, d, v, risco: (regras.analise === 'todos' ? 0.08 : 0.01) / parcelas });
        aReceber.set(rodada + k, conta);
        detalhes.push(`Parcela ${k}/${parcelas}: ${reais(v)} na rodada ${rodada + k}`);
      }
    } else {
      if (recusa) detalhes.push(`Não parcelou (${recusa}); pagou à vista.`);
      if (valor < cheio) detalhes.push(`Desconto no Pix: ${reais(cheio - valor)}`);
      const taxa = centavos((valor * taxaVista) / 100);
      if (taxa) detalhes.push(`Taxa da maquininha (${taxaVista.toLocaleString('pt-BR')}%) paga pelo cliente: ${reais(taxa)}`);
      avista += taxa; lucro += taxa; receita += taxa;
      detalhes.push(`Recebido agora: ${reais(valor + taxa)}`);
    }
    if (convencido) detalhes.push(`${quem(vendedor)} convenceu o cliente.`);
    detalhes.splice(3, 0, `Pagamento: ${forma}`);
    feedbacks.push(`Comprou ${item} · ${forma}.`);
    avaliar({
      comprou: true, produto: produto.id,
      gostou: `Gostou de ${produto.nome} (★ ${produto.estrelas}), ${caro ? 'mesmo pagando caro' : `pelo preço de ${reais(preco)}`}, e pagou com ${forma}.${convencido ? ' O atendimento ajudou a decidir.' : ''}`,
      naoGostou: recusa ? `Não pôde parcelar: ${recusa}.` : caro ? `O preço estava acima do normal (margem de ${vaga.margem}%).` : 'Nada a reclamar.',
      ...(faltouUnidade && { faltou: `Só havia 1 unidade de ${produto.nome} exposta.` }),
    }, { area: alvo.a.id, ...(caro && { critica: 'preço' as Motivo }), ...(faltouUnidade && { faltou: produto.id }) });
    // Quanto cada funcionário viabilizou nesta venda (margem do que passou pela mão dele).
    const ganho = preco - alvo.i.cost;
    for (const [funcao, campo] of [['comprador', 'comprado'], ['repositor', 'reposto']] as const) {
      const usadas = Math.min(n, (alvo.i as any)[campo] ?? 0);
      if (usadas && ativa.get(funcao)) { gerou(c, funcao, ganho * usadas); (alvo.i as any)[campo] -= usadas; }
    }
    if (convencido) gerou(c, 'vendedor', ganho * n);
    if (depois) gerou(c, 'caixa', ganho * n);
    eventos.push({ t, produto: alvo.i.productId, msg: `✅ ${visitante} comprou ${item} por ${reais(valor)} · ${forma}`, detalhes });
  }
  if (total) eventos.push({ t, msg: `${total === 1 ? '1 visitante entrou' : `${total} visitantes entraram`}${vindos.length ? ` (${vindos.join(', ')})` : ''}.`, detalhes: feedbacks.map((f, n) => `Visitante ${n + 1}: ${f}`) });

  for (const [vence, { valor: v, itens: novos, boletos }] of aReceber) {
    c.receber ??= [];
    const conta = c.receber.find((x: any) => x.vence === vence);
    if (conta) {
      conta.itens = [...(conta.itens ?? [`Saldo anterior: ${reais(conta.valor)}`]), ...novos].slice(-60);
      conta.valor = centavos(conta.valor + v);
    } else c.receber.push({ vence, valor: centavos(v), itens: novos.slice(-60) });
    if (boletos.length) (c.receber.find((x: any) => x.vence === vence).boletos ??= []).push(...boletos);
  }
  c.receber?.sort((a: any, b: any) => a.vence - b.vence);
  // À vista entra o que foi pago; das vendas parceladas, só a entrada e o antecipado.
  const entrou = centavos(bruto - fiado + avista + recebido);
  c.companyCash = centavos(c.companyCash + entrou);
  if (entrou) anotar(c, rodada, 'receita', entrou);
  const h = Math.floor(t / 3_600_000) * 3_600_000;
  const horas: Hora[] = (c.horas ??= []);
  let hora = horas.find((x) => x.h === h);
  if (!hora) horas.push((hora = { h, vendas: 0, receita: 0, lucro: 0, visitantes: 0, compradores: 0 }));
  hora.vendas += unidades; hora.visitantes += total; hora.compradores += compradores;
  hora.receita = centavos(hora.receita + receita); hora.lucro = centavos(hora.lucro + lucro);
  c.horas = horas.slice(-24);
  // `d` é a ordem de entrada na tela; o milissegundo extra deixa cada aviso único.
  eventos.forEach((e, n) => { e.d = n; e.t = t + n; });
  for (const sinal of sinais) {
    const lote: Lote | undefined = registrar(c, sinal);
    if (!lote) continue;
    const resumo = resumir(lote, (id) => CATALOGO[loja].find((p) => p.id === id)?.nome ?? id, (id) => AREAS.find((a) => a.id === id)!.nome);
    const alunos = aprender(c, lote, ativa, sorte);
    const movidos = ativa.has('repositor') ? reorganizar(c, itens, ativa.get('repositor').nivel ?? 0) : [];
    eventos.push({ t, msg: '📊 Resumo de 100 avaliações dos clientes', detalhes: [...resumo, alunos.length ? `Entregue a: ${alunos.join(' e ')}.` : 'Sem Comprador nem Repositor para aprender.', ...movidos] });
  }
  c.feed = [...eventos.reverse(), ...(c.feed ?? [])].slice(0, 150);
  c.avaliacoes = [...avaliacoes.reverse(), ...(c.avaliacoes ?? [])].slice(0, 100);
  return { visitantes: total, unidades, receita, recebido };
}

/** Processa tudo que aconteceu desde a última vez. */
export async function processarVendas(userId: string) {
  for (const d of await lista('companies', 'ownerId', userId)) {
    const c = { ...d.data() };
    const agora = Date.now();
    const visitas = Math.floor((agora - (c.lastSaleAt ?? agora)) / INTERVALO_VISITA);
    const itens = (await lista('inventory', 'companyId', d.id)).map((x) => normalizar(x.data(), x.id));
    const equipe = (await lista('employees', 'companyId', d.id)).map((x) => x.data());
    c.companyCash ??= 0;
    const rodada = getCurrentRound();
    // Sem leva nova, só grava se havia salário desatualizado (saves antigos).
    if (c.lastSaleAt && visitas < 1 && c.contas) {
      if (sincronizarSalarios(c, equipe, rodada)) await setDoc(d.ref, c);
      continue;
    }
    const caloteAntes = c.calotes ?? 0;
    delete c.mudancasSalario;
    const diasAtras = (t: number) => Math.round((new Date(agora).setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / DIA);
    const inicio = c.lastSaleAt ?? agora;
    const soma = { visitantes: 0, unidades: 0, receita: 0, recebido: 0 };
    const primeira = Math.max(1, visitas - MAX_VISITAS + 1); // fora por mais de 24h: vale o período recente
    for (let v = primeira; v <= visitas; v++) {
      const t = inicio + v * INTERVALO_VISITA;
      const r = simularLeva(c, itens, equipe, t, Math.max(1, rodada - diasAtras(t)));
      soma.visitantes += r.visitantes; soma.unidades += r.unidades; soma.receita += r.receita; soma.recebido += r.recebido;
    }
    gerarContas(c, equipe, rodada);
    // Ausência de 5 minutos ou mais vira um resumo, mesmo sem nenhuma venda.
    if (visitas * INTERVALO_VISITA >= 5 * 60_000) {
      const vencido = atrasadas(c, rodada).reduce((a, x) => a + x.valor, 0);
      const calote = (c.calotes ?? 0) - caloteAntes;
      c.resumo = { t: agora, msg: [
        `Enquanto você esteve fora: ${soma.visitantes} visitantes, ${soma.unidades} unidades vendidas e ${reais(soma.receita)} em vendas.`,
        soma.recebido ? `Recebido de vendas a prazo: ${reais(soma.recebido)}.` : '',
        calote > 0 ? `Calotes: ${reais(calote)}.` : '',
        ...(c.mudancasSalario ?? []),
        vencido ? `Contas atrasadas: ${reais(vencido)}.${equipe.length ? ' A equipe está parada até o pagamento.' : ''}` : '',
        visitas > MAX_VISITAS ? `As vendas contam só as últimas ${LIMITE_OFFLINE_H}h fora.` : '',
      ].filter(Boolean).join('\n') };
    }
    delete c.mudancasSalario;
    c.lastSaleAt = inicio + visitas * INTERVALO_VISITA;
    delete c.paidAt;

    const batch = writeBatch(db);
    for (const { id, ...dados } of itens) batch.set(doc(db, 'inventory', id), dados);
    batch.set(d.ref, c);
    await batch.commit();
  }
}

/** Cada troca de nome custa mais: R$ 500, R$ 750, R$ 1.000... */
export const custoRenomear = (c: any) => 500 + 250 * (c.renomeacoes ?? 0);

export async function renomear(userId: string, companyId: string, nome: string) {
  const u = await ler('users', userId);
  const c = await ler('companies', companyId);
  const novo = nome.trim().slice(0, 30);
  if (!novo || novo === c.name) throw new Error('Digite um nome diferente.');
  const custo = custoRenomear(c);
  if (custo > (u.personalCash ?? 0)) throw new Error('Saldo pessoal insuficiente.');
  const batch = writeBatch(db);
  batch.set(doc(db, 'companies', companyId), { ...c, name: novo, renomeacoes: (c.renomeacoes ?? 0) + 1 });
  batch.update(doc(db, 'users', userId), { personalCash: increment(-custo) });
  await batch.commit();
}

/** Declaração de encerramento: o que volta para a conta pessoal e o que é cobrado. */
export function declaracao(loja: any, itens: Item[], equipe: any[], rodada: number) {
  const c = structuredClone(loja);
  gerarContas(c, equipe, rodada);
  const soma = (l: { valor: number }[]) => centavos(l.reduce((a, x) => a + x.valor, 0));
  const investido = patrimonioDe(c);
  const imovel = centavos(investido * 0.7);
  const estoque = centavos(itens.reduce((a, i) => a + (i.stock + naLoja(i)) * i.cost, 0) * 0.5);
  const caixa = centavos(c.companyCash ?? 0);
  const receber = soma(c.receber ?? []);
  const contas = soma((c.contas ?? []).filter((x: Conta) => x.vence <= rodada));
  const multas = centavos(ativos(c, rodada).reduce((a, k) => a + CAMPANHAS.find((s) => s.id === k.id)!.multa, 0));
  return { investido, taxas: centavos(investido - imovel), imovel, estoque, caixa, receber, contas, multas, total: centavos(imovel + estoque + caixa + receber - contas - multas) };
}

/** Fecha a loja: quita as dívidas e credita (ou debita) o saldo na conta pessoal. */
export async function fecharLoja(userId: string, companyId: string) {
  const c = await ler('companies', companyId);
  if (!c) return;
  const inventario = await lista('inventory', 'companyId', companyId);
  const equipe = await lista('employees', 'companyId', companyId);
  const d = declaracao(c, inventario.map((x) => normalizar(x.data(), x.id)), equipe.map((x) => x.data()), getCurrentRound());
  const batch = writeBatch(db);
  batch.delete(doc(db, 'companies', companyId));
  for (const x of inventario) batch.delete(doc(db, 'inventory', x.id));
  for (const x of equipe) batch.delete(doc(db, 'employees', x.id));
  batch.update(doc(db, 'users', userId), { personalCash: increment(d.total) });
  await batch.commit();
}

/** Com a conta pessoal negativa, sacar o caixa da loja não gasta turno. */
export async function sacarCaixa(userId: string, companyId: string) {
  const c = await ler('companies', companyId);
  if (!(c.companyCash > 0)) return;
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', userId), { personalCash: increment(c.companyCash) });
  batch.set(doc(db, 'companies', companyId), { ...c, companyCash: 0 });
  await batch.commit();
}

export async function fecharResumo(companyId: string) {
  const c = await ler('companies', companyId);
  delete c.resumo;
  await setDoc(doc(db, 'companies', companyId), c);
}
