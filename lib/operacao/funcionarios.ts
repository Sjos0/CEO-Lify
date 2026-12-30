// O que a equipe faz: compra, reposição, margens, salários e reorganização.
import { CATALOGO, type Loja } from '@/lib/produtos';
import { avaliarRetorno, type Aprendizado } from '@/lib/aprendizado';
import type { Funcoes, Evento, Item, Funcao, Empresa, Funcionario, EquipeAtiva } from '@/lib/dominio/tipos';
import { FUNCOES, INTERVALO_FUNCIONARIO, AREAS } from '@/lib/dominio/constantes';
import { ajustes, ordenados, centavos, reais, naLoja, naArea, noEstoque, nivelDe, salarioDe, livreNoEstoque, capArea, doCatalogo, custoCompra, nivelQualidade, qualidadeNivel, misturarCompra, nota } from '@/lib/dominio/regras';
import { anotar, sincronizarSalarios } from '@/lib/operacao/contas';

/** A margem fixada no Repositor prevalece sobre a do mostruário. */
function fixarMargens(c: Empresa, itens: Item[]) {
  const margens = ajustes(c).repositor.margens ?? {};
  for (const i of itens)
    if (margens[i.productId] !== undefined) for (const v of Object.values(i.areas)) v!.margem = margens[i.productId];
}

function repor(itens: Item[], c: Empresa, max: number) {
  const sabe = (c.aprendizado as Aprendizado | undefined)?.repositor;
  const feito: string[] = [];
  const cfg = ajustes(c).repositor;
  // Áreas bem avaliadas são abastecidas primeiro, com os produtos mais procurados.
  for (const { id, nome } of [...AREAS].sort((a, b) => (sabe?.areas[b.id] ?? 0) - (sabe?.areas[a.id] ?? 0))) {
    const { estrategia = 'ordem', ordem = [] } = cfg[id] ?? {};
    const peso = (i: Item) => nota(estrategia, doCatalogo(c, i), i.vendidos);
    for (const i of ordenados(itens, id, ordem).sort((a, b) => (sabe?.produtos[b.productId] ?? 0) - (sabe?.produtos[a.productId] ?? 0) || peso(b) - peso(a))) {
      const vaga = i.areas[id]!;
      const n = Math.max(0, Math.min(vaga.alvo - vaga.qtd, i.stock, capArea(c, id) - naArea(itens, id), max));
      if (!n) continue;
      vaga.qtd += n;
      i.stock -= n;
      i.reposto = (i.reposto ?? 0) + n;
      max -= n;
      feito.push(`${n}x ${doCatalogo(c, i).nome} em ${nome}`);
    }
  }
  return feito;
}

/** Compra o que está acabando. Os 3 primeiros do mercado na estratégia têm prioridade. */
function abastecer(c: Empresa, itens: Item[], caixa: number, cfg: Funcoes['comprador'], max: number, dono: { companyId: string; ownerId: string }) {
  const catalogo = CATALOGO[c.offerId as Loja];
  const vendidos = (id: string) => itens.find((i) => i.productId === id)?.vendidos ?? 0;
  const peso = (id: string) => {
    const p = catalogo.find((x) => x.id === id)!;
    const estrelas = qualidadeNivel(p, nivelQualidade(c, p, itens.find((i) => i.productId === id)));
    return nota(cfg.estrategia, { ...p, estrelas }, vendidos(id));
  };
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
    const nivel = nivelQualidade(c, p, i);
    const unitario = custoCompra(p, nivel);
    const n = Math.min(30, max, livreNoEstoque(c, itens), Math.floor((caixa - gasto) / unitario));
    if (n <= 0) continue;
    if (!i) itens.push((i = { companyId: dono.companyId, ownerId: dono.ownerId, id: `${dono.companyId}_${id}`, productId: id, cost: p.custo, stock: 0, areas: {} }));
    Object.assign(i, misturarCompra(i, p, n, nivel));
    i.stock += n;
    i.comprado = (i.comprado ?? 0) + n;
    max -= n;
    gasto += n * unitario;
    feito.push(`${n}x ${p.nome} por R$ ${(n * unitario).toFixed(2).replace('.', ',')}`);
  }
  return { gasto: centavos(gasto), feito };
}

/** Leva os produtos mais procurados para a melhor área, trocando com o menos procurado se preciso. */
export function reorganizar(c: Empresa, itens: Item[], nivel: number) {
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

export const quem = (e: Funcionario) => e.nome ?? FUNCOES[e.funcao as Funcao].nome;

/** Ajusta os salários pelo retorno de cada função e avisa o que mudou. */
export function revisarSalarios(c: Empresa, equipe: Funcionario[], rodada: number, t: number, eventos: Evento[]) {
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
}

/** Comprador e Repositor fazem o que der nesta leva. */
export function trabalharEquipe(c: Empresa, itens: Item[], equipe: Funcionario[], ativa: EquipeAtiva, t: number, rodada: number, eventos: Evento[]) {
  // O relógio só reinicia quando o funcionário faz algo; sem trabalho, ele segue de prontidão.
  const ultimos = (c.ultimos ??= {});
  const naHora = (f: Funcao) => t - (ultimos[f] ?? -Infinity) >= INTERVALO_FUNCIONARIO;
  const comprador = ativa.get('comprador');
  if (comprador && naHora('comprador')) {
    const cfg = ajustes(c, equipe).comprador;
    const { gasto, feito } = abastecer(c, itens, c.companyCash! - cfg.caixaMinimo, cfg, nivelDe(comprador).lote, comprador);
    if (gasto) {
      ultimos.comprador = t;
      c.companyCash = centavos(c.companyCash! - gasto);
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
}
