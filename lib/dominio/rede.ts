// Rede de Negócios: regras puras (papéis, validação e efeito dos gerentes).
import type { Empresa, Funcao, Funcionario, Rede } from '@/lib/dominio/tipos';

export const MAX_FILIAIS = 3;
export const GERENTES = ['gerenteFinanceiro', 'gerenteMarketing'] as const;
/** Teto é o valor do Especialista. Marketing: visitantes a mais. Financeiro: corte no risco de calote e atraso. */
export const EFEITO = { marketing: [0.06, 0.1, 0.15], financeiro: [0.25, 0.4, 0.6] };

export const ehGerente = (f: Funcao | string) => (GERENTES as readonly string[]).includes(f);
export const daLoja = <T extends { funcao: Funcao | string }>(equipe: T[]) => equipe.filter((e) => !ehGerente(e.funcao));
export const idsDaRede = (r: Pick<Rede, 'matrizId' | 'filiaisIds'>) => [r.matrizId, ...r.filiaisIds];
export const papel = (r: Rede, id: string) => (r.matrizId === id ? 'MA' : `F${r.filiaisIds.indexOf(id) + 1}`);
export const nomeNaRede = (r: Rede, id: string) => `${r.nome} (${r.matrizId === id ? 'Matriz' : `Filial 0${r.filiaisIds.indexOf(id) + 1}`})`;

export function validarRede(lojas: Map<string, Empresa>, matrizId: string, filiaisIds: string[]) {
  const matriz = lojas.get(matrizId);
  if (!matriz) throw new Error('Escolha a matriz.');
  if (!filiaisIds.length) throw new Error('Escolha ao menos uma filial.');
  if (filiaisIds.length > MAX_FILIAIS) throw new Error(`No máximo ${MAX_FILIAIS} filiais.`);
  if (new Set([matrizId, ...filiaisIds]).size !== filiaisIds.length + 1) throw new Error('A mesma loja foi escolhida duas vezes.');
  for (const id of [matrizId, ...filiaisIds]) {
    const c = lojas.get(id);
    if (!c) throw new Error('Loja não encontrada.');
    if (c.redeId) throw new Error(`${c.name} já faz parte de uma rede.`);
    if (c.offerId !== matriz.offerId) throw new Error('As filiais precisam ser do mesmo ramo da matriz.');
  }
}

/** Efeito dos gerentes em vigor (equipe da matriz). */
export function bonusDaRede(equipeMatriz: Funcionario[]) {
  const de = (f: Funcao, v: number[]) => { const e = equipeMatriz.find((x) => x.funcao === f); return e ? v[e.nivel ?? 0] : 0; };
  return { mkt: de('gerenteMarketing', EFEITO.marketing), fin: de('gerenteFinanceiro', EFEITO.financeiro) };
}
export type Bonus = ReturnType<typeof bonusDaRede>;
