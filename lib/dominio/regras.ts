// Regras puras da loja: cálculo e consulta, sem banco e sem alterar estado.
import { CATALOGO, MARGEM_SUGERIDA, type Loja, type Produto } from '@/lib/produtos';
import { comercioOffers, propertiesList } from '@/lib/gameData';
import { FUNCOES_MEDIDAS, SALARIO_APRENDIZ, promovido } from '@/lib/aprendizado';
import type { Funcoes, Conta, Contrato, AreaId, Item, Prazo, Empresa, Funcionario, ItemSalvo, LoteEstoque } from '@/lib/dominio/tipos';
import { CAPACIDADE, NIVEIS, AREAS, CUSTO_POR_ESTRELA, MELHORIA, VALOR_ESTRELA, RECOMPRA } from '@/lib/dominio/constantes';

export const maxEquipe = (c: Empresa) => 3 * (c.nivelEquipe ?? 1);
/** Ajustes de cada função. Ficam na loja, então sobrevivem à demissão. */
export function ajustes(c: Empresa, equipe: Funcionario[] = []): Funcoes {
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
export const centavos = (v: number) => Math.round(v * 100) / 100;
export const reais = (v: number) => `R$ ${v.toFixed(2).replace('.', ',')}`;
export const precoVenda = (custo: number, margem: number) => centavos((custo * (100 + margem)) / 100);
export const naLoja = (i: Item) => Object.values(i.areas ?? {}).reduce((a, v) => a + (v?.qtd ?? 0), 0);
export const naArea = (itens: Item[], area: AreaId) => itens.reduce((a, i) => a + (i.areas?.[area]?.qtd ?? 0), 0);
export const noEstoque = (itens: Item[]) => itens.reduce((a, i) => a + i.stock, 0);
export const margemDe = (areas: Item['areas']): number | undefined => AREAS.map((a) => areas[a.id]?.margem).find((m) => m !== undefined);
export const comMargem = (areas: Item['areas'], margem = 0): Item['areas'] =>
  Object.fromEntries(Object.entries(areas).map(([id, v]) => [id, { ...v!, margem }]));
/** Só o que tem unidades expostas aparece nas listagens do mostruário. */
export const expostos = (itens: Item[], area: AreaId, ordem?: string[]) => ordenados(itens, area, ordem).filter((i) => i.areas[area]!.qtd > 0);
/** Converte o mostruário único da v1.1 para a área "centro". */
export function normalizar(d: ItemSalvo, id: string): Item {
  const { shelf, margin, ...resto } = d;
  const areas = d.areas ?? (shelf! > 0 ? { centro: { qtd: shelf!, alvo: shelf!, margem: margin ?? 0 } } : {});
  // A margem é do produto: lojas antigas com margens diferentes adotam a do primeiro cômodo.
  const item: Item = { ...resto, id, areas: comMargem(areas, margemDe(areas)) };
  // Antes da v1.10.2 a qualidade era uma média: vira o nível válido mais próximo, com o mesmo custo.
  const p = item.lotes || item.qualidade === undefined ? undefined : Object.values(CATALOGO).flat().find((x) => x.id === item.productId);
  if (p) {
    const q = Math.min(5, p.estrelas + Math.max(0, Math.round(item.qualidade! - p.estrelas)));
    if (Math.abs(q - item.qualidade!) > 1e-6) {
      item.desbloqueado = Math.ceil(item.qualidade! - p.estrelas - 1e-9);
      item.qualidade = q;
    }
  }
  return item;
}
export function chanceDeCompra(loja: Loja, margem: number, estrelas: number) {
  const [min, max] = MARGEM_SUGERIDA[loja];
  const preco = Math.max(0, 1 - Math.max(0, margem - min) / (2 * max - min));
  return 0.6 * preco * (0.5 + estrelas / 10);
}
export const nivelDe = (e: Pick<Funcionario, 'nivel'>) => NIVEIS[e.nivel ?? 0];
export const salarioDe = (c: Pick<Empresa, 'retorno'>, e: Pick<Funcionario, 'funcao' | 'nivel'>): number => (FUNCOES_MEDIDAS.includes(e.funcao) && !promovido(c, e.funcao) ? SALARIO_APRENDIZ : nivelDe(e).custo);
export const capEstoque = (c: Empresa) => CAPACIDADE * (c.nivelEstoque ?? 1);
export const capArea = (c: Empresa, area: AreaId) => AREAS.find((a) => a.id === area)!.cap * (c.nivelMostruario ?? 1);
/** Espaço que sobra no estoque. Nunca negativo. */
export const livreNoEstoque = (c: Empresa, itens: Item[]) => Math.max(0, capEstoque(c) - noEstoque(itens));
/** Mantém uma quantidade entre 0 e o máximo permitido. */
export const limitarQtd = (qtd: number, max: number) => Math.max(0, Math.min(max, qtd));
/** Quanto de um produto cabe numa área: o que há dele e o espaço que a área ainda tem. */
export function maxNaArea(c: Empresa, itens: Item[], i: Item, area: AreaId) {
  const antes = i.areas[area]?.qtd ?? 0;
  return limitarQtd(i.stock + antes, capArea(c, area) - naArea(itens, area) + antes);
}
export const custoAmpliar = (c: Empresa, nivel: number) => (comercioOffers.find((o) => o.id === c.offerId)?.basePrice ?? 0) * nivel;
export const atrasadas = (c: Empresa, rodada: number): Conta[] => (c.contas ?? []).filter((x: Conta) => x.vence < rodada);
export const ativos = (c: Empresa, rodada: number): Contrato[] => (c.contratos ?? []).filter((k: Contrato) => rodada < k.inicio + k.prazo);
/** Valor do negócio: fundação + imóvel + ampliações. */
export function patrimonioDe(c: Empresa) {
  let v = (comercioOffers.find((o) => o.id === c.offerId)?.basePrice ?? 0) + (propertiesList.find((p) => p.id === c.imovelId)?.priceValue ?? 0);
  for (const nivel of [c.nivelEstoque ?? 1, c.nivelMostruario ?? 1, c.nivelEquipe ?? 1]) for (let n = 1; n < nivel; n++) v += custoAmpliar(c, n);
  return v;
}
export const regrasPrazo = (c: Empresa): Prazo => {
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
export const doCatalogo = (c: Empresa, i: Item) => CATALOGO[c.offerId as Loja].find((p) => p.id === i.productId)!;
/** Quanto maior, maior a prioridade. Estratégia antiga ou desconhecida não muda a ordem. */
export function nota(estrategia: string, p: Produto, vendidos = 0) {
  if (estrategia === 'vendidos') return vendidos;
  if (estrategia === 'qualidade') return p.estrelas;
  if (estrategia === 'equilibrado') return p.estrelas / p.custo;
  if (estrategia === 'menor') return -p.custo;
  return estrategia === 'maior' ? p.custo : 0;
}
/** Cada troca de nome custa mais: R$ 500, R$ 750, R$ 1.000... */
export const custoRenomear = (c: Empresa) => 500 + 250 * (c.renomeacoes ?? 0);

export const qualidadeDe = (i: Item | undefined, p: Produto) => i?.qualidade ?? p.estrelas;
/** Quantos níveis um produto tem até chegar a 5 estrelas. */
export const maxNiveis = (p: Produto) => Math.max(0, Math.ceil(5 - p.estrelas - 1e-9));
/**
 * Nível desbloqueado na loja. Save de antes da v1.9.2 não tem o registro: quem tem
 * qualidade acima do catálogo (comprou Premium) ganha o nível inteiro que a cobre.
 */
export function nivelQualidade(c: Empresa, p: Produto, i?: Item) {
  const salvo = c.melhorias?.[p.id];
  const nivel = salvo ?? i?.desbloqueado ?? Math.ceil((i?.qualidade ?? p.estrelas) - p.estrelas - 1e-9);
  return Number.isFinite(nivel) ? Math.max(0, Math.min(maxNiveis(p), nivel)) : 0;
}
export const qualidadeNivel = (p: Produto, nivel: number) => Math.min(5, p.estrelas + nivel);
export const custoCompra = (p: Produto, nivel: number) => centavos(p.custo * (1 + CUSTO_POR_ESTRELA * (qualidadeNivel(p, nivel) - p.estrelas)));
/** Preço para desbloquear `nivel`, proporcional às estrelas que ele de fato soma. */
export const custoMelhoria = (p: Produto, nivel: number) =>
  Math.round(p.custo * MELHORIA.base * MELHORIA.fator ** (nivel - 1) * (qualidadeNivel(p, nivel) - qualidadeNivel(p, nivel - 1)));
type ComCusto = Pick<Item, 'cost' | 'stock' | 'areas' | 'qualidade' | 'lotes'>;
/** Lotes do item, do de menor qualidade (vende primeiro) ao de maior. `padrao` é a qualidade do catálogo. */
export function lotesDe(i: ComCusto, padrao = 0): LoteEstoque[] {
  if (i.lotes) return i.lotes.map((l) => ({ ...l }));
  const n = i.stock + naLoja(i as Item);
  return n ? [{ q: i.qualidade ?? padrao, c: i.cost, n }] : [];
}
/** Parte os lotes entre o que está exposto (menor qualidade) e o que está no estoque. */
export function separarLotes(i: ComCusto, padrao = 0) {
  let falta = naLoja(i as Item);
  const loja: LoteEstoque[] = [], estoque: LoteEstoque[] = [];
  for (const l of lotesDe(i, padrao)) {
    const n = Math.min(l.n, falta);
    falta -= n;
    if (n) loja.push({ ...l, n });
    if (l.n > n) estoque.push({ ...l, n: l.n - n });
  }
  return { loja, estoque };
}
export const somaCusto = (lotes: LoteEstoque[]) => centavos(lotes.reduce((a, l) => a + l.n * l.c, 0));
/** Tira `qtd` unidades de uma lista, a começar pela menor qualidade. */
export function tirarDe(lotes: LoteEstoque[], qtd: number) {
  const tiradas: LoteEstoque[] = [], resto: LoteEstoque[] = [];
  for (const l of lotes) {
    const n = Math.min(l.n, qtd);
    qtd -= n;
    if (n) tiradas.push({ ...l, n });
    if (l.n > n) resto.push({ ...l, n: l.n - n });
  }
  return { tiradas, resto };
}
/** Regrava custo, qualidade e lotes do item a partir dos lotes que sobraram. */
export function comLotes(lotes: LoteEstoque[], i: Pick<Item, 'cost' | 'qualidade'> | undefined, padrao: number) {
  const juntos: LoteEstoque[] = [];
  for (const l of [...lotes].sort((a, b) => a.q - b.q)) {
    const mesmo = juntos.find((x) => x.q === l.q);
    if (!mesmo) juntos.push({ ...l });
    else {
      if (mesmo.c !== l.c) mesmo.c = Math.round(((mesmo.c * mesmo.n + l.c * l.n) / (mesmo.n + l.n)) * 10000) / 10000;
      mesmo.n += l.n;
    }
  }
  const atual = juntos[0];
  const cost = atual?.c ?? i!.cost;
  const qualidade = atual?.q ?? i?.qualidade ?? padrao;
  return {
    cost, lotes: juntos.length > 1 ? juntos : undefined,
    ...(i?.qualidade !== undefined || qualidade !== padrao ? { qualidade } : {}),
  };
}
/** A compra entra como lote da sua qualidade; qualidades diferentes nunca se misturam. */
export function misturarCompra(i: Item | undefined, p: Produto, qtd: number, nivel: number) {
  const antes = i ? lotesDe(i, p.estrelas) : [];
  return comLotes([...antes, { q: qualidadeNivel(p, nivel), c: custoCompra(p, nivel), n: qtd }], antes.length ? i : i && { cost: i.cost }, p.estrelas);
}
/** "3/4" quando há mais de uma qualidade. */
export const rotuloQualidade = (lotes: LoteEstoque[]) => lotes.map((l) => String(Math.round(l.q * 10) / 10).replace('.', ',')).join('/');
/** Como o cliente enxerga o preço: comparado ao que aquela qualidade costuma valer. */
export function margemPercebida(i: Item, p: Produto, margem: number) {
  const dif = qualidadeDe(i, p) - p.estrelas;
  if (!dif && i.cost === p.custo) return margem;
  const justo = p.custo * (1 + dif * (dif > 0 ? VALOR_ESTRELA.acima : VALOR_ESTRELA.abaixo));
  return Math.round((precoVenda(i.cost, margem) / justo - 1) * 100);
}

/** Devolução sai do estoque, do lote mais antigo, pelo custo dele. */
export function devolucao(i: ComCusto, qtd: number) {
  const { tiradas } = tirarDe(separarLotes(i).estoque, qtd);
  const custo = somaCusto(tiradas);
  const volta = centavos(custo * RECOMPRA);
  return { volta, prejuizo: centavos(custo - volta), tiradas };
}
