// Quem é o cliente e como ele decide. O perfil é interno: o jogador nunca o vê.
import { MARGEM_SUGERIDA, type Loja } from '@/lib/produtos';

export type Perfil = 'leigo' | 'logico' | 'premium' | 'curioso' | 'presenteador';
export interface Cliente { perfil: Perfil; tolerancia: number; orcamento: number; variedade: number; apetite: number }

const PERFIS: [Perfil, number][] = [['leigo', 0.4], ['logico', 0.3], ['premium', 0.12], ['curioso', 0.08], ['presenteador', 0.1]];
const sortearDe = <T,>(pesos: [T, number][], r: number) => (pesos.find(([, p]) => (r -= p) < 0) ?? pesos[pesos.length - 1])[0];
/** Sem teto fixo: cada item a mais é `chance` vezes menos provável que o anterior. */
const emSequencia = (chance: number, r: number) => 1 + Math.floor(Math.log(1 - r) / Math.log(chance));
/** Quantas unidades de um produto. Quem vem presentear tende a levar mais. */
export const quantidade = (sorte: () => number, apetite: number) => emSequencia(apetite, sorte());

/** Maioria com pouco para gastar, alguns com folga; o bolso e o estoque é que limitam a cesta. */
export function sortearCliente(precoMedio: number, sorte: () => number): Cliente {
  const perfil = sortearDe(PERFIS, sorte());
  const tolerancia = 0.75 + sorte() * 0.5;
  const presente = perfil === 'presenteador';
  const orcamento = precoMedio * (1.5 - 3 * Math.log(1 - sorte())) * (presente ? 1.5 : 1);
  return { perfil, tolerancia, orcamento, variedade: emSequencia(presente ? 0.55 : 0.3, sorte()), apetite: presente ? 0.45 : 0.3 };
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
  if (cli.perfil === 'leigo' || cli.perfil === 'presenteador') return Math.max(0, 1 - excesso / (top ? 4 * max : 3 * max));
  // Lógico (e premium diante de qualidade comum): cobra qualidade pelo que paga.
  const exigencia = estrelas >= 4.9 ? 2.2 : estrelas >= 4 ? 1.4 : 0.9;
  return Math.max(0, 1 - excesso / (exigencia * max));
}

export const chanceDoCliente = (loja: Loja, cli: Cliente, percebida: number, estrelas: number) =>
  (cli.perfil === 'curioso' ? 0.2 : 0.6) * fatorPreco(loja, cli, percebida, estrelas) * (0.5 + estrelas / 10);
