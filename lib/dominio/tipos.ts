// Tipos do domínio da loja. Só definições, sem lógica.
import type { Loja } from '@/lib/produtos';
import type { Aprendizado, Lote } from '@/lib/aprendizado';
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
/** Unidades de mesma qualidade `q`, com custo unitário `c`. */
export interface LoteEstoque { q: number; c: number; n: number }
export interface Item {
  /** Só existe com 2+ qualidades. Cobre estoque e mostruário; as `naLoja` unidades de menor qualidade são as expostas. */
  lotes?: LoteEstoque[];
  /** Nível de qualidade já comprado, preservado na conversão de save com média. */
  desbloqueado?: number;
  id: string; companyId: string; ownerId: string; productId: string; cost: number;
  stock: number; areas: Partial<Record<AreaId, Vaga>>;
  /** Margem do produto, guardada mesmo fora do mostruário. */
  margem?: number;
  /** Com `cost`, descreve o lote à venda (o de menor qualidade); sem o campo vale a do catálogo. */
  qualidade?: number;
  /** Contadores de venda e do que cada funcionário viabilizou; saves antigos não têm. */
  vendidos?: number; comprado?: number; reposto?: number;
}
export interface Avaliacao {
  t: number; visitante: string; comprou: boolean; produto?: string;
  gostou: string; naoGostou: string; faltou: string; motivo?: string;
}
export type Funcao = 'comprador' | 'repositor' | 'vendedor' | 'financeiro' | 'marketing' | 'caixa' | 'gerenteFinanceiro' | 'gerenteMarketing';
export type Estrategia = keyof typeof ESTRATEGIAS_COMPRA;
/** Regras das vendas a prazo. Não gasta turno. */
export interface Prazo {
  dinheiro: boolean; debito: boolean; credito: boolean; parcCartao: boolean; boleto: boolean;
  taxaDebito: number; taxaCredito: number; taxaParcelado: number; taxaAntecipa: number; taxaPorParcela: number; juros: number; parcelas: number; minima: number; entrada: number;
  limite: number; analise: 'rigorosa' | 'todos'; antecipar: boolean; pix: boolean; descontoPix: number;
}

/** Vendas a prazo que vencem numa rodada. */
export interface Recebivel { vence: number; valor: number; itens?: string[]; boletos?: Boleto[] }
export interface Retorno { valor?: number; ultimo?: number; bons?: number; ruins?: number; promovido?: boolean }
/** `prazo` como está no save, inclusive os campos de antes da v1.8. */
export type PrazoSalvo = Partial<Omit<Prazo, 'credito'>> & { credito?: boolean | Prazo['analise']; meio?: 'ambos' | 'cartao' | 'crediario'; cartaoVista?: boolean };
export interface FuncoesSalvas {
  comprador?: Partial<Funcoes['comprador']>;
  repositor?: Funcoes['repositor'];
  marketing?: Partial<Funcoes['marketing']>;
}
/** Documento de `companies`. Opcional = pode faltar em save antigo ou loja recém-criada. */
export interface Empresa {
  name: string; ownerId: string; offerId: Loja; imovelId?: string;
  /** Níveis de qualidade desbloqueados, por id de produto. */
  melhorias?: Record<string, number>;
  redeId?: string;
  /** Gerado pelos gerentes nesta loja, ainda não creditado à matriz. */
  ganhoRede?: { mkt: number; fin: number };
  companyCash?: number;
  nivelEstoque?: number; nivelMostruario?: number; nivelEquipe?: number;
  funcoes?: FuncoesSalvas;
  contas?: Conta[]; pagas?: string[]; divida?: number; geradoAte?: number;
  contratos?: Contrato[]; fluxo?: Fluxo;
  aPrazo?: boolean; prazo?: PrazoSalvo; receber?: Recebivel[]; calotes?: number;
  doPrazo?: { rodada: number; total: number; prazo: number };
  horas?: Hora[]; feed?: Evento[]; avaliacoes?: Avaliacao[];
  lastSaleAt?: number; paidAt?: number; renomeacoes?: number;
  resumo?: { t: number; msg: string }; mudancasSalario?: string[];
  ultimos?: Partial<Record<Funcao, number>>;
  retorno?: Record<string, Retorno>; rodadaRetorno?: number;
  aprendizado?: Aprendizado; lote?: Lote;
}
/** Documento de `redes`. Os gerentes são `employees` da matriz. */
export interface Rede { ownerId: string; nome: string; ramo: string; matrizId: string; filiaisIds: string[] }
/** Documento de `employees`. `estrategia` e `caixaMinimo` são da v1.4. */
export interface Funcionario {
  companyId: string; ownerId: string; funcao: Funcao; nivel?: number; nome?: string;
  estrategia?: Estrategia; caixaMinimo?: number;
}
/** Documento de `users` (só o que o comércio usa). */
export interface Usuario { turns?: number; personalCash?: number; createdAt?: number; lastTurnUpdate?: number }
/** Item como está em `inventory`, inclusive o mostruário único da v1.1. */
export type ItemSalvo = Omit<Item, 'id' | 'areas'> & { areas?: Item['areas']; shelf?: number; margin?: number };
/** Quem está trabalhando na leva (vazio com conta atrasada). */
export type EquipeAtiva = Map<Funcao, Funcionario>;
