// Quem é o cliente e como ele decide. O perfil é interno: o jogador nunca o vê.
import { MARGEM_SUGERIDA, type Loja } from '@/lib/produtos';

export type Perfil = 'leigo' | 'logico' | 'premium';
export interface Cliente { perfil: Perfil; tolerancia: number; orcamento: number; variedade: number }

export const MAX_UNIDADES = 10;
const sortearDe = (pesos: [number, number][], r: number) => (pesos.find(([, p]) => (r -= p) < 0) ?? pesos[pesos.length - 1])[0];
/** Quantos produtos diferentes a pessoa pretende levar. */
const VARIEDADE: [number, number][] = [[1, 0.68], [2, 0.21], [3, 0.08], [4, 0.03]];
/** Quantas unidades de cada um. */
export const quantidade = (sorte: () => number) => sortearDe([[1, 0.68], [2, 0.2], [3, 0.08], [5, 0.04]], sorte());

/** Cidadão mediano: orçamento proporcional ao preço da loja, com variação individual. */
export function sortearCliente(precoMedio: number, sorte: () => number): Cliente {
  const r = sorte();
  const perfil: Perfil = r < 0.5 ? 'leigo' : r < 0.85 ? 'logico' : 'premium';
  const tolerancia = 0.75 + sorte() * 0.5;
  const folga = sorte();
  return { perfil, tolerancia, orcamento: precoMedio * (2 + 14 * folga * folga), variedade: sortearDe(VARIEDADE, sorte()) };
}

/**
 * Quanto o preço pesa (1 = nada, 0 = recusa). `percebida` é o preço comparado ao que a
 * qualidade costuma valer; o cliente não conhece a margem da loja, só esse resultado.
 */
export function fatorPreco(loja: Loja, cli: Pick<Cliente, 'perfil' | 'tolerancia'>, percebida: number, estrelas: number) {
  const [min, max] = MARGEM_SUGERIDA[loja];
  const excesso = Math.max(0, percebida - min) / cli.tolerancia;
  const top = estrelas >= 4.9;
  // Há quem valorize o que é caro, mas só quando a qualidade é a máxima. O teto de 135% sobre o valor
  // justo cobre uma margem de 100% num produto melhorado (que custa mais do que o cliente enxerga).
  if (cli.perfil === 'premium' && top) return percebida <= 135 ? 0.9 : Math.max(0, 0.9 - (percebida - 135) / 100);
  if (cli.perfil === 'leigo') return Math.max(0, 1 - excesso / (top ? 4 * max : 3 * max));
  // Lógico (e premium diante de qualidade comum): cobra qualidade pelo que paga.
  const exigencia = estrelas >= 4.9 ? 2.2 : estrelas >= 4 ? 1.4 : 0.9;
  return Math.max(0, 1 - excesso / (exigencia * max));
}

export const chanceDoCliente = (loja: Loja, cli: Cliente, percebida: number, estrelas: number) =>
  0.6 * fatorPreco(loja, cli, percebida, estrelas) * (0.5 + estrelas / 10);
