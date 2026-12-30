export const MAX_TURNS = 50;
export const TURN_REGEN_MS = 5 * 60 * 1000;

/** Turnos ganhos pelo tempo real decorrido, guardando o resto para o próximo. */
export function recarregarTurnos(turns: number, ultimo: number, agora: number) {
  const n = turns < MAX_TURNS ? Math.floor((agora - ultimo) / TURN_REGEN_MS) : 0;
  return n > 0 ? { turns: Math.min(MAX_TURNS, turns + n), lastTurnUpdate: ultimo + n * TURN_REGEN_MS } : null;
}
