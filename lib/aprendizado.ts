/** Aprendizado dos funcionários com as avaliações: placar de 100, resumo e retorno x salário. */
export const CICLO = 100;
export const SALARIO_APRENDIZ = 715;
/** Funções cujo retorno dá para medir: começam como aprendiz até provar resultado. */
export const FUNCOES_MEDIDAS = ['comprador', 'repositor', 'vendedor', 'caixa'];
/** Rodadas seguidas para promover ou alertar. */
export const RODADAS_PROVA = 2;

import type { Fornecedor } from './dominio/tipos';

type Mapa = Record<string, number>;
export type Motivo = 'preço' | 'falta' | 'não gostou' | 'qualidade' | 'pagamento';
export interface Sinal { comprou: boolean; produto?: string; faltou?: string; motivo?: Motivo; critica?: Motivo; area?: string }
export interface Lote { n: number; faltas: Mapa; elogios: Mapa; criticas: Record<string, Mapa>; motivos: Mapa; areas: Record<string, { bom: number; ruim: number }> }
export interface Aprendizado { comprador?: { produtos: Mapa; fornecedor?: Record<string, Fornecedor> }; repositor?: { produtos: Mapa; areas: Mapa } }

const vazio = (): Lote => ({ n: 0, faltas: {}, elogios: {}, criticas: {}, motivos: {}, areas: {} });
const somar = (m: Mapa, k: string) => { m[k] = (m[k] ?? 0) + 1; };
const topo = (m: Mapa, n = 3) => Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, n);
const rejeicoes = (l: Lote) => Object.fromEntries(Object.entries(l.criticas).map(([id, m]) => [id, Object.values(m).reduce((a, b) => a + b, 0)]));

export function resumir(l: Lote, nome: (id: string) => string, area: (id: string) => string): string[] {
  const lista = (m: Mapa) => topo(m).map(([id, n]) => `${nome(id)} (${n})`).join(', ') || 'nenhum';
  const criticados = topo(rejeicoes(l)).map(([id, n]) => `${nome(id)} (${n}, principalmente ${topo(l.criticas[id], 1)[0][0]})`).join(', ') || 'nenhum';
  const qualidade = topo(Object.fromEntries(Object.entries(l.criticas).filter(([, m]) => m.qualidade).map(([id, m]) => [id, m.qualidade])));
  return [
    ...(qualidade.length ? [`Qualidade criticada: ${qualidade.map(([id, n]) => `${nome(id)} (${n})`).join(', ')}`] : []),
    `Mais sentidos falta: ${lista(l.faltas)}`,
    `Mais elogiados (compraram e gostaram): ${lista(l.elogios)}`,
    `Mais criticados: ${criticados}`,
    `Motivos de não-compra: ${topo(l.motivos, 4).map(([m, n]) => `${m} (${n})`).join(', ') || 'nenhum'}`,
    ...Object.entries(l.areas).map(([id, a]) => `${area(id)}: ${Math.round((100 * a.bom) / (a.bom + a.ruim))}% das visitas terminaram em compra`),
  ];
}

/** Dados novos pesam `alfa`; o resto do histórico decai aos poucos. Mais competência = mais rápido e menos ruído. */
function misturar(antes: Mapa, sinal: Mapa, nivel: number, sorte: () => number): Mapa {
  const alfa = [0.25, 0.45, 0.7][nivel];
  const ruido = [0.4, 0.2, 0][nivel];
  return Object.fromEntries([...new Set([...Object.keys(antes), ...Object.keys(sinal)])].map((k) =>
    [k, (1 - alfa) * (antes[k] ?? 0) + alfa * (sinal[k] ?? 0) * (1 + ruido * (sorte() * 2 - 1))]));
}

export function aprender(c: any, l: Lote, equipe: Map<string, any>, sorte: () => number): string[] {
  const rej = rejeicoes(l);
  const demanda: Mapa = {};
  for (const id of new Set([...Object.keys(l.faltas), ...Object.keys(l.elogios), ...Object.keys(rej)]))
    demanda[id] = (l.faltas[id] ?? 0) + (l.elogios[id] ?? 0) - (rej[id] ?? 0);
  // Crítica de qualidade não é falta de procura: o Repositor a ignora, e o Comprador em modo misto troca o fornecedor.
  const semQualidade = Object.fromEntries(Object.entries(demanda).map(([id, n]) => [id, n + (l.criticas[id]?.qualidade ?? 0)]));
  const misto = c.funcoes?.comprador?.fornecedor === 'misto';
  const areas = Object.fromEntries(Object.entries(l.areas).map(([id, a]) => [id, (a.bom - a.ruim) / (a.bom + a.ruim)]));
  const a: Aprendizado = (c.aprendizado ??= {});
  const alunos: string[] = [];
  const comprador = equipe.get('comprador');
  if (comprador) {
    const nivel = comprador.nivel ?? 0;
    const fornecedor = { ...a.comprador?.fornecedor };
    // Quanto mais competente, menos reclamações precisa para perceber o problema.
    if (misto)
      for (const [id, m] of Object.entries(l.criticas))
        if ((m.qualidade ?? 0) >= [10, 6, 4][nivel]) fornecedor[id] = fornecedor[id] === 'economico' ? 'padrao' : 'premium';
    a.comprador = {
      produtos: misturar(a.comprador?.produtos ?? {}, misto ? semQualidade : demanda, nivel, sorte),
      ...(Object.keys(fornecedor).length && { fornecedor }),
    };
    alunos.push('Comprador');
  }
  const repositor = equipe.get('repositor');
  if (repositor) {
    const n = repositor.nivel ?? 0;
    a.repositor = { produtos: misturar(a.repositor?.produtos ?? {}, semQualidade, n, sorte), areas: misturar(a.repositor?.areas ?? {}, areas, n, sorte) };
    alunos.push('Repositor');
  }
  return alunos;
}

/** Conta a avaliação no lote; devolve o lote fechado quando chega a 100. */
export function registrar(c: any, s: Sinal): Lote | undefined {
  const l: Lote = (c.lote ??= vazio());
  l.n++;
  if (s.faltou) somar(l.faltas, s.faltou);
  if (s.comprou && s.produto) somar(l.elogios, s.produto);
  if (s.critica && s.produto) somar((l.criticas[s.produto] ??= {}), s.critica);
  if (s.motivo) somar(l.motivos, s.motivo);
  if (s.area) { const a = (l.areas[s.area] ??= { bom: 0, ruim: 0 }); a[s.comprou ? 'bom' : 'ruim']++; }
  if (l.n < CICLO) return;
  c.lote = vazio();
  return l;
}

export const promovido = (c: any, funcao: string) => !!c.retorno?.[funcao]?.promovido;

export function gerou(c: any, funcao: string, valor: number) {
  const r = ((c.retorno ??= {})[funcao] ??= {});
  r.valor = Math.round(((r.valor ?? 0) + valor) * 100) / 100;
}

/** Na virada da rodada compara o que cada um gerou com o salário. Devolve os avisos. */
export function avaliarRetorno(c: any, rodada: number, equipe: any[], cheio: (e: any) => number) {
  const avisos: { funcao: string; tipo: 'promovido' | 'alerta'; valor: number; salario: number }[] = [];
  if (c.rodadaRetorno === undefined) c.rodadaRetorno = rodada;
  if (rodada <= c.rodadaRetorno) return avisos;
  c.rodadaRetorno = rodada;
  for (const e of equipe.filter((x) => FUNCOES_MEDIDAS.includes(x.funcao))) {
    const r = ((c.retorno ??= {})[e.funcao] ??= {});
    const salario = r.promovido ? cheio(e) : SALARIO_APRENDIZ;
    const valor = r.valor ?? 0;
    r.ultimo = valor;
    r.valor = 0;
    // Para subir precisa pagar o salário cheio; para ficar, também.
    r.bons = valor >= cheio(e) ? (r.bons ?? 0) + 1 : 0;
    r.ruins = valor < salario ? (r.ruins ?? 0) + 1 : 0;
    if (!r.promovido && r.bons >= RODADAS_PROVA) {
      r.promovido = true;
      avisos.push({ funcao: e.funcao, tipo: 'promovido', valor, salario: cheio(e) });
    } else if (r.ruins >= RODADAS_PROVA) {
      r.promovido = false;
      avisos.push({ funcao: e.funcao, tipo: 'alerta', valor, salario });
    }
  }
  return avisos;
}
