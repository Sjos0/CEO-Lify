// Comportamento da loja 3D: só visualização, lê a atividade e nunca altera o jogo.
import type { Evento } from '@/lib/dominio/tipos';

export type P = [number, number]; // posição no piso (x, z) em metros
export interface Passo { p: P; espera?: number; agua?: boolean; balcao?: boolean; pega?: boolean; larga?: boolean }
export interface Ator { s: number; pos: P; rota: Passo[]; espera: number; carga: boolean; funcao?: string; compra?: boolean; bebendo?: boolean; noBalcao?: boolean; atual?: Passo; semAgua?: boolean }
export interface Cena { atores: Ator[]; pausaAgua: number }

export const ENTRADA: P = [6, -10.4];
export const BALCAO: P = [7.8, 1.9];
export const BEBEDOURO: P = [5.6, 3.8];
export const BASE: Record<string, P> = { repositor: [7.95, 8.25], comprador: [7.05, 8.25], vendedor: [6.2, 0.4], caixa: [7.7, 3.8] };
const SPRITE: Record<string, number> = { repositor: 3, comprador: 4, vendedor: 5, caixa: 6 };
const VITRINES: P[] = [[3.4, -8.6], [3.4, -5.8], [6.6, -5.8], [3.4, -2], [6.6, -2], [3.4, 1.2]];
// Caminhos da cadeira de cada um (sala da equipe) até o salão, e do salão ao estoque.
const SAIDA: Record<string, P[]> = {
  comprador: [[6.2, 8.25], [6.2, 5.5], [7.2, 5.5], [7.2, 4.4]],
  repositor: [[7.95, 8.85], [6.2, 8.85], [6.2, 5.5], [7.2, 5.5], [7.2, 4.4]],
};
const AO_ESTOQUE: P[] = [[5.8, 4.2], [3.2, 4.4], [2.4, 4.4], [2.4, 5.6], [2.7, 7.6]];
const CORREDOR: P[] = [[4.5, 0]];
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

/** Sentado: descansando na própria cadeira da sala da equipe. */
export const sentado = (a: Ator) => !!a.funcao && (a.funcao === 'repositor' || a.funcao === 'comprador') && !a.rota.length && a.pos === BASE[a.funcao];

function cliente(compra: boolean, atraso: number, r: Sorte): Ator {
  const v = sorteio(VITRINES, r);
  const corredor: P = [5, v[1]];
  const rota: Passo[] = [{ p: corredor }, { p: v, espera: 1.5 }, { p: corredor },
    ...(compra ? [...ir([5.8, 1.5]), { p: BALCAO, espera: 4, balcao: true }, ...ir([5.8, 1.5])] : []), { p: ENTRADA }];
  return { s: Math.floor(r() * 3), pos: ENTRADA, espera: atraso, carga: false, compra, rota };
}

/** Vendedor fica na área dos clientes: aborda um deles na vitrine e volta ao posto. */
function abordar(c: Cena, alvo: Ator) {
  const vendedor = c.atores.find((a) => a.funcao === 'vendedor');
  const parada = alvo.rota.find((p) => VITRINES.includes(p.p));
  if (!vendedor || !parada || vendedor.rota.length > 8) return;
  const v = parada.p;
  parada.espera = 16; // o cliente espera o vendedor chegar
  vendedor.rota = [...vendedor.rota, ...ir([5, v[1]]),
    { p: [v[0] + (v[0] < 5 ? 0.7 : -0.7), v[1]], espera: 3 },
    ...ir([5, v[1]], BASE.vendedor)];
}

export function eventos(c: Cena, novos: Evento[], r: Sorte = Math.random) {
  let atraso = 0;
  const chegaram: Ator[] = [];
  for (const e of novos) {
    const entrou = e.msg.match(/^(\d+) visitantes? entr/);
    if (entrou) {
      const vendas = novos.filter((x) => Math.abs(x.t - e.t) < 1000 && x.msg.startsWith('✅')).length;
      for (let i = 0; i < Math.min(Number(entrou[1]), 8); i++) {
        if (c.atores.filter((a) => !a.funcao).length >= MAX_CLIENTES) break;
        const a = cliente(i < vendas, (atraso += 1.4), r);
        chegaram.push(a);
        c.atores.push(a);
      }
      continue;
    }
    const f = e.msg.startsWith('Repositor') ? 'repositor' : e.msg.startsWith('Comprador') && e.msg.includes('comprou') ? 'comprador' : '';
    const a = c.atores.find((x) => x.funcao === f);
    if (!a || a.rota.length > 8) continue; // já tem serviço na fila
    const sai = SAIDA[f], volta = [...sai].reverse();
    const v = sorteio(VITRINES, r);
    const servico: Passo[] = f === 'repositor'
      ? [...ir(...sai, ...AO_ESTOQUE.slice(0, -1)), { p: AO_ESTOQUE[4], espera: 2, pega: true },
        ...ir(...[...AO_ESTOQUE].reverse().slice(1, -1), [5, v[1]]), { p: v, espera: 2, larga: true }, ...ir([5, v[1]], [5.8, 1.5], ...volta, BASE[f])]
      : [...ir(...sai, [5.8, -1]), { p: ENTRADA, espera: 3, pega: true }, ...ir(...CORREDOR, ...AO_ESTOQUE.slice(0, -1)),
        { p: AO_ESTOQUE[4], espera: 2, larga: true }, ...ir(...[...AO_ESTOQUE].reverse().slice(1), ...volta, BASE[f])];
    a.rota = [...a.rota, ...servico];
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
  if (a.funcao === 'caixa') a.rota = [beber, ...ir(BASE.caixa)];
  else if (a.funcao === 'vendedor') a.rota = [...ir([5.8, 1.5]), beber, ...ir([5.8, 1.5], BASE.vendedor)];
  else if (a.funcao) a.rota = [...ir(...SAIDA[a.funcao]), beber, ...ir(...[...SAIDA[a.funcao]].reverse(), BASE[a.funcao])];
  else { a.semAgua = true; a.rota = [...ir([5, a.pos[1]]), beber, ...ir([5, 0]), ...a.rota.slice(-1)]; }
  c.pausaAgua = 20 + r() * 30;
}

export function passo(c: Cena, dt: number, r: Sorte = Math.random) {
  c.pausaAgua -= dt;
  const atendendo = c.atores.some((a) => !a.funcao && a.noBalcao);
  // Cliente no balcão: o operador de caixa volta do bebedouro.
  const caixa = c.atores.find((a) => a.funcao === 'caixa');
  if (atendendo && caixa && (caixa.bebendo || caixa.rota.some((p) => p.agua))) {
    Object.assign(caixa, { bebendo: false, espera: 0, atual: undefined, rota: ir(BASE.caixa) });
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
    if (alvo.pega) a.carga = true;
    if (alvo.larga) a.carga = false;
  }
  c.atores = c.atores.filter((a) => a.funcao || a.rota.length || a.espera > 0);
}
