// Comportamento da loja 3D: só visualização, lê a atividade e nunca altera o jogo.
import type { Evento } from '@/lib/dominio/tipos';

export type P = [number, number]; // posição no piso (x, z) em metros
export interface Passo { p: P; espera?: number; agua?: boolean; balcao?: boolean }
export interface Ator { s: number; pos: P; rota: Passo[]; espera: number; carga: boolean; funcao?: string; compra?: boolean; bebendo?: boolean; noBalcao?: boolean; atual?: Passo; semAgua?: boolean }
export interface Cena { atores: Ator[]; pausaAgua: number }

export const ENTRADA: P = [6, -10.4];
export const BALCAO: P = [7.8, 1.9];
export const BEBEDOURO: P = [5.6, 3.8];
export const ATENDE: P = [7.8, 3.7];
export const BASE: Record<string, P> = { repositor: [2.4, 7], comprador: [7.2, 6.6], vendedor: [7.1, 3.8] };
const SPRITE: Record<string, number> = { repositor: 3, comprador: 4, vendedor: 5 };
const VITRINES: P[] = [[3.4, -8.6], [3.4, -5.8], [6.6, -5.8], [3.4, -2], [6.6, -2], [3.4, 1.2]];
const PORTA_EQUIPE: P[] = [[7.2, 5.5], [7.2, 4.4], [5.8, 4.2], [5.8, -1]];
const PORTA_ESTOQUE: P[] = [[2.4, 5.6], [2.4, 4.4], [4, 3], [4.5, 0]];
const MAX_CLIENTES = 14;
type Sorte = () => number;

const ir = (...l: P[]): Passo[] => l.map((p) => ({ p }));
const sorteio = <T,>(l: T[], r: Sorte) => l[Math.floor(r() * l.length)];
export const novaCena = (): Cena => ({ atores: [], pausaAgua: 15 });

export function equipe(c: Cena, funcoes: string[]) {
  c.atores = c.atores.filter((a) => !a.funcao || funcoes.includes(a.funcao));
  for (const f of Object.keys(BASE)) {
    if (funcoes.includes(f) && !c.atores.some((a) => a.funcao === f))
      c.atores.push({ funcao: f, s: SPRITE[f], pos: BASE[f], rota: [], espera: 0, carga: false });
  }
}

function cliente(compra: boolean, atraso: number, r: Sorte): Ator {
  const v = sorteio(VITRINES, r);
  const corredor: P = [5, v[1]];
  const rota: Passo[] = [{ p: corredor }, { p: v, espera: 1.5 }, { p: corredor },
    ...(compra ? [...ir([5.8, 1.5]), { p: BALCAO, espera: 4, balcao: true }, ...ir([5.8, 1.5])] : []), { p: ENTRADA }];
  return { s: Math.floor(r() * 3), pos: ENTRADA, espera: atraso, carga: false, compra, rota };
}

/** Vendedor aborda um cliente na vitrine e volta ao balcão. */
function abordar(c: Cena, alvo: Ator) {
  const vendedor = c.atores.find((a) => a.funcao === 'vendedor');
  const parada = alvo.rota.find((p) => VITRINES.includes(p.p));
  if (!vendedor || !parada) return;
  const v = parada.p;
  parada.espera = 8; // o cliente espera o vendedor chegar
  vendedor.bebendo = false;
  vendedor.atual = undefined;
  vendedor.espera = 0;
  vendedor.rota = [...ir([6, 3.7], [5.8, 1.5], [5, v[1]]), { p: [v[0] + (v[0] < 5 ? 0.7 : -0.7), v[1]], espera: 3 }, ...ir([5, v[1]], [5.8, 1.5], [6, 3.7], BASE.vendedor)];
}

export function eventos(c: Cena, novos: Evento[], r: Sorte = Math.random) {
  let atraso = 0;
  const chegaram: Ator[] = [];
  for (const e of novos) {
    const entrou = e.msg.match(/^(\d+) visitantes? entr/);
    if (entrou) {
      const vendas = novos.filter((x) => x.t === e.t && x.msg.startsWith('✅')).length;
      for (let i = 0; i < Math.min(Number(entrou[1]), 8); i++) {
        if (c.atores.filter((a) => !a.funcao).length >= MAX_CLIENTES) break;
        const a = cliente(i < vendas, (atraso += 1.4), r);
        chegaram.push(a);
        c.atores.push(a);
      }
      continue;
    }
    const livre = (f: string) => c.atores.find((a) => a.funcao === f && (!a.rota.length || a.bebendo || a.rota.some((p) => p.agua)));
    if (e.msg.startsWith('Repositor')) {
      const a = livre('repositor');
      if (!a) continue;
      const v = sorteio(VITRINES, r);
      Object.assign(a, { carga: true, bebendo: false, espera: 0, atual: undefined, rota: [...ir(...PORTA_ESTOQUE, [5, v[1]]), { p: v, espera: 2 }, ...ir([5, v[1]], ...[...PORTA_ESTOQUE].reverse(), BASE.repositor)] });
    } else if (e.msg.startsWith('Comprador') && e.msg.includes('comprou')) {
      const a = livre('comprador');
      if (!a) continue;
      Object.assign(a, { carga: false, bebendo: false, espera: 0, atual: undefined, rota: [...ir(...PORTA_EQUIPE), { p: ENTRADA, espera: 3 }, ...ir([4.5, 0], ...[...PORTA_ESTOQUE].reverse(), BASE.repositor, ...[...PORTA_ESTOQUE], [5.8, -1], ...[...PORTA_EQUIPE].reverse(), BASE.comprador)] });
    }
  }
  if (novos.some((e) => e.msg.startsWith('✅') && e.detalhes?.some((d) => d.endsWith('convenceu o cliente.')))) {
    const alvo = chegaram.find((a) => a.compra);
    if (alvo) abordar(c, alvo);
  }
}

const aguaOcupada = (c: Cena) => c.atores.some((a) => a.bebendo || a.rota.some((p) => p.agua));

/** Ida opcional ao bebedouro: uma pessoa por vez, com intervalo aleatório. */
function talvezBeber(c: Cena, r: Sorte) {
  if (c.pausaAgua > 0 || aguaOcupada(c)) return;
  const candidatos = c.atores.filter((a) => a.funcao
    ? !a.rota.length && a.espera <= 0
    : !a.compra && !a.semAgua && a.rota.length === 2 && a.espera <= 0); // já olhou a vitrine
  if (!candidatos.length) return;
  const a = sorteio(candidatos, r);
  const beber: Passo = { p: BEBEDOURO, espera: 4, agua: true };
  if (a.funcao === 'repositor') a.rota = [...ir([2.4, 5.6], [2.4, 4.4]), beber, ...ir([2.4, 4.4], [2.4, 5.6], BASE.repositor)];
  else if (a.funcao === 'comprador') a.rota = [...ir([7.2, 5.5], [7.2, 4.4]), beber, ...ir([7.2, 4.4], [7.2, 5.5], BASE.comprador)];
  else if (a.funcao === 'vendedor') a.rota = [beber, ...ir(BASE.vendedor)];
  else { a.semAgua = true; a.rota = [...ir([5, a.pos[1]]), beber, ...ir([5, 0]), ...a.rota.slice(-1)]; }
  c.pausaAgua = 20 + r() * 30;
}

export function passo(c: Cena, dt: number, r: Sorte = Math.random) {
  c.pausaAgua -= dt;
  const atendendo = c.atores.some((a) => !a.funcao && a.noBalcao);
  const vendedor = c.atores.find((a) => a.funcao === 'vendedor');
  // Chegou cliente no balcão: o vendedor vai para a frente dele e espera junto.
  if (vendedor && (!vendedor.rota.length || vendedor.bebendo || vendedor.rota.some((p) => p.agua))) {
    const destino = atendendo ? ATENDE : BASE.vendedor;
    const ultimo = vendedor.rota.at(-1)?.p ?? vendedor.pos;
    if ((atendendo && (vendedor.bebendo || ultimo !== ATENDE)) || (!vendedor.rota.length && !vendedor.bebendo && vendedor.pos !== destino)) {
      Object.assign(vendedor, { bebendo: false, espera: 0, atual: undefined, rota: ir(destino) });
    }
  }
  if (!atendendo) talvezBeber(c, r);
  for (const a of c.atores) {
    if (a.espera > 0) {
      a.espera -= dt;
      if (a.espera <= 0) { a.bebendo = false; a.noBalcao = false; }
      continue;
    }
    const alvo = a.rota[0];
    if (!alvo) continue;
    const dx = alvo.p[0] - a.pos[0], dz = alvo.p[1] - a.pos[1], d = Math.hypot(dx, dz), anda = 2.2 * dt;
    if (d > anda) { a.pos = [a.pos[0] + (dx / d) * anda, a.pos[1] + (dz / d) * anda]; continue; }
    a.pos = alvo.p;
    a.rota = a.rota.slice(1);
    a.espera = alvo.espera ?? 0;
    a.bebendo = !!alvo.agua;
    a.noBalcao = !!alvo.balcao;
    if (a.funcao === 'comprador' && alvo.p === ENTRADA) a.carga = true;
    if (a.funcao === 'repositor' && (alvo.espera === 2 || alvo.p === BASE.repositor)) a.carga = false;
    if (a.funcao === 'comprador' && alvo.p === BASE.repositor) a.carga = false;
  }
  c.atores = c.atores.filter((a) => a.funcao || a.rota.length || a.espera > 0);
}
