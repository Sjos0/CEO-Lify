// Tipos do domínio da loja. Só definições, sem lógica.
import type { AREAS, ESTRATEGIAS_COMPRA, ESTRATEGIAS_REPOSICAO } from './constantes';

export type Reposicao = keyof typeof ESTRATEGIAS_REPOSICAO;
export interface Funcoes {
  comprador: { estrategia: Estrategia; caixaMinimo: number; produtos: string[] };
  repositor: Partial<Record<AreaId, { estrategia: Reposicao; ordem: string[] }>> & { margens?: Record<string, number> };
  marketing: { campanhas: string[]; prazo: number };
}
export interface Boleto { venda: string; d: string; v: number; risco: number; atrasado?: boolean }
export interface Conta { id: string; desc: string; valor: number; vence: number }
export interface Contrato { id: string; inicio: number; prazo: number }
export interface Evento { t: number; msg: string; detalhes?: string[]; produto?: string; d?: number }
export interface Hora { h: number; vendas: number; receita: number; lucro: number; visitantes: number; compradores: number }
export type Fluxo = Record<string, { receita: number; despesa: number }>;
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
/** Regras das vendas a prazo. Não gasta turno. */
export interface Prazo {
  dinheiro: boolean; debito: boolean; credito: boolean; parcCartao: boolean; boleto: boolean;
  taxaDebito: number; taxaCredito: number; taxaParcelado: number; taxaAntecipa: number; taxaPorParcela: number; juros: number; parcelas: number; minima: number; entrada: number;
  limite: number; analise: 'rigorosa' | 'todos'; antecipar: boolean; pix: boolean; descontoPix: number;
}
