// Regras puras da loja: cálculo e consulta, sem banco e sem alterar estado.
import { CATALOGO, MARGEM_SUGERIDA, type Loja, type Produto } from '@/lib/produtos';
import { comercioOffers, propertiesList } from '@/lib/gameData';
import { FUNCOES_MEDIDAS, SALARIO_APRENDIZ, promovido } from '@/lib/aprendizado';
import type { Funcoes, Conta, Contrato, AreaId, Item, Prazo, Empresa, Funcionario, ItemSalvo } from '@/lib/dominio/tipos';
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
  return { ...resto, id, areas: comMargem(areas, margemDe(areas)) };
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
  const nivel = salvo ?? Math.ceil((i?.qualidade ?? p.estrelas) - p.estrelas - 1e-9);
  return Number.isFinite(nivel) ? Math.max(0, Math.min(maxNiveis(p), nivel)) : 0;
}
export const qualidadeNivel = (p: Produto, nivel: number) => Math.min(5, p.estrelas + nivel);
export const custoCompra = (p: Produto, nivel: number) => centavos(p.custo * (1 + CUSTO_POR_ESTRELA * (qualidadeNivel(p, nivel) - p.estrelas)));
/** Preço para desbloquear `nivel`, proporcional às estrelas que ele de fato soma. */
export const custoMelhoria = (p: Produto, nivel: number) =>
  Math.round(p.custo * MELHORIA.base * MELHORIA.fator ** (nivel - 1) * (qualidadeNivel(p, nivel) - qualidadeNivel(p, nivel - 1)));
/** Custo e qualidade médios depois de somar `qtd` unidades ao que a loja já tem. */
export function misturarCompra(i: Item | undefined, p: Produto, qtd: number, nivel: number): { cost: number; qualidade?: number } {
  const tinha = i ? i.stock + naLoja(i) : 0;
  const media = (antes: number, novo: number) => (!tinha || antes === novo ? novo : Math.round(((antes * tinha + novo * qtd) / (tinha + qtd)) * 10000) / 10000);
  const cost = media(i?.cost ?? p.custo, custoCompra(p, nivel));
  const qualidade = media(qualidadeDe(i, p), qualidadeNivel(p, nivel));
  return i?.qualidade !== undefined || qualidade !== p.estrelas ? { cost, qualidade } : { cost };
}
/** Como o cliente enxerga o preço: comparado ao que aquela qualidade costuma valer. */
export function margemPercebida(i: Item, p: Produto, margem: number) {
  const dif = qualidadeDe(i, p) - p.estrelas;
  if (!dif && i.cost === p.custo) return margem;
  const justo = p.custo * (1 + dif * (dif > 0 ? VALOR_ESTRELA.acima : VALOR_ESTRELA.abaixo));
  return Math.round((precoVenda(i.cost, margem) / justo - 1) * 100);
}

/** Valor que volta ao caixa e prejuízo de devolver `qtd` unidades. */
export function devolucao(i: Pick<Item, 'cost'>, qtd: number) {
  const volta = centavos(i.cost * qtd * RECOMPRA);
  return { volta, prejuizo: centavos(i.cost * qtd - volta) };
}
