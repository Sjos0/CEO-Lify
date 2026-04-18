/**
 * Utility functions for global game time and rounds.
 */

export function getCurrentRound(ignoreOverride = false): number {
  if (!ignoreOverride && typeof window !== 'undefined') {
    const override = localStorage.getItem('devRoundOverride');
    if (override !== null) {
      return parseInt(override, 10);
    }
  }

  // Data base para a Rodada 0. 
  // Configurado para iniciar em 15 de Abril de 2026.
  const START_DATE = new Date('2026-04-15T00:00:00-03:00').getTime();
  const now = Date.now();
  
  const diff = now - START_DATE;
  const daysPassed = Math.floor(diff / (1000 * 60 * 60 * 24));
  
  // A rodada nunca pode ser menor que 0
  return Math.max(0, daysPassed);
}
