// Constantes do domínio da loja. Só valores, sem lógica.
import type { Loja } from '@/lib/produtos';
import type { Funcao } from './tipos';

export const CAPACIDADE = 150;
/** Fração do custo médio que o fornecedor paga numa devolução. */
export const RECOMPRA = 0.6;
export const INTERVALO_VISITA = 20 * 1000;
export const POR_DOIS_MIN = (2 * 60 * 1000) / INTERVALO_VISITA;
/** Limite de vendas processadas com o jogo fechado. O resumo avisa quando é atingido. */
export const LIMITE_OFFLINE_H = 24;
export const MAX_VISITAS = (LIMITE_OFFLINE_H * 3_600_000) / INTERVALO_VISITA;
export const DIA = 24 * 60 * 60 * 1000;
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
  gerenteFinanceiro: ['Davi Rocha', 'Helena Prates', 'Ismael Silva'],
  gerenteMarketing: ['Luana Freitas', 'Otávio Nery', 'Clara Valente'],
};
export const FUNCOES: Record<Funcao, { nome: string; faz: string }> = {
  comprador: { nome: 'Comprador', faz: 'Compra produtos para o estoque sozinho, respeitando o caixa mínimo.' },
  repositor: { nome: 'Repositor', faz: 'Repõe sozinho as áreas de venda, na ordem que você definir.' },
  vendedor: { nome: 'Vendedor', faz: 'Tenta convencer quem não se interessou pelos produtos.' },
  financeiro: { nome: 'Assistente Financeiro', faz: 'Paga as contas da rodada com 1 turno. Comande em Financeiro > Contas a pagar.' },
  marketing: { nome: 'Assistente de Marketing', faz: 'Contrata ou renova as publicidades escolhidas com 1 turno. Comande em Serviços.' },
  caixa: { nome: 'Operador de Caixa', faz: 'Libera vendas a prazo. Configure em Financeiro > Pagamento.' },
  gerenteFinanceiro: { nome: 'Gerente Financeiro', faz: 'Coordena a cobrança e o financeiro de toda a rede.' },
  gerenteMarketing: { nome: 'Gerente de Marketing', faz: 'Coordena o marketing de toda a rede.' },
};
export const COMUNS = { vendidos: 'Mais vendidos', qualidade: 'Maior qualidade', equilibrado: 'Equilibrados', menor: 'Menor preço', maior: 'Maior preço' };
export const ESTRATEGIAS_COMPRA = { ...COMUNS, escolhidos: 'Personalizado' };
export const ESTRATEGIAS_REPOSICAO = { ...COMUNS, ordem: 'Minha ordem' };
/** Comprador e repositor agem a cada 4 minutos; o nível define quantas unidades por vez. */
export const INTERVALO_FUNCIONARIO = 4 * 60 * 1000;
// peso = quanto a área chama atenção dos visitantes
export const AREAS = [
  { id: 'vitrine', nome: 'Vitrine', cap: 30, peso: 4 },
  { id: 'frente', nome: 'Frente da loja', cap: 30, peso: 3 },
  { id: 'centro', nome: 'Centro da loja', cap: 45, peso: 2 },
  { id: 'fundos', nome: 'Fundos', cap: 45, peso: 1 },
] as const;
/** Vendas a prazo liberadas além do teto, para a primeira venda da rodada não travar. */
export const FOLGA_TETO = 50;

/** Cada estrela desbloqueada acima do catálogo encarece a reposição nesta proporção. */
export const CUSTO_POR_ESTRELA = 0.4;
/** Investimento do 1º nível: custo do produto × BASE; cada nível seguinte multiplica por FATOR. */
export const MELHORIA = { base: 200, fator: 3 };
/** Quanto o cliente aceita pagar a mais, ou quer de desconto, por estrela em relação ao catálogo. */
export const VALOR_ESTRELA = { acima: 0.28, abaixo: 0.2 };
