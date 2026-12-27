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

  // A temporada começa no dia em que o jogo é criado: Rodada 1, depois +1 por dia.
  if (typeof window === 'undefined') return 1;
  const raw = localStorage.getItem('ceolify-db');
  const createdAt: number | undefined = raw ? JSON.parse(raw).users?.local?.createdAt : undefined;
  if (!createdAt) return 1;

  const meiaNoite = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  const daysPassed = Math.round((meiaNoite(Date.now()) - meiaNoite(createdAt)) / 86_400_000);
  return Math.max(1, daysPassed + 1);
}
