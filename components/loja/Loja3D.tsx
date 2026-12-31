'use client';
// Loja 3D (renderizada em Blood): só visualização, lê a atividade e nunca altera o jogo.
import { useEffect, useRef, useState } from 'react';
import cena from './cena3d.json';
import type { Evento } from '@/lib/dominio/tipos';

type P = [number, number]; // posição no piso (x, z) em metros
interface Ator { s: number; rota: P[]; pos: P; espera: number; carga: boolean; aoChegar?: (a: Ator) => void }

const ENTRADA: P = [6, -10.4];
const BALCAO: P = [7.8, 1.9];
const VITRINES: P[] = [[3.4, -8.6], [3.4, -5.8], [6.6, -5.8], [3.4, -2], [6.6, -2], [3.4, 1.2]];
const DESCANSO: P = [7.2, 6.6];
const PORTA_EQUIPE: P[] = [[7.2, 5.5], [7.2, 4.4], [5.8, 4.2], [5.8, -1]];
const PORTA_ESTOQUE: P[] = [[2.4, 5.6], [2.4, 4.4], [4, 3], [4.5, 0]];
const sorteio = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)];

function cliente(compra: boolean, atraso: number): Ator {
  const v = sorteio(VITRINES);
  const corredor: P = [5, v[1]];
  const sai: P[] = compra ? [corredor, [5.8, 1.5], BALCAO, [5.8, 1.5], ENTRADA] : [corredor, ENTRADA];
  return { s: Math.floor(Math.random() * 3), pos: ENTRADA, espera: atraso, carga: false, rota: [[5, v[1]], v, ...sai] };
}

export default function Loja3D({ feed, funcoes }: { feed: Evento[]; funcoes: string[] }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const grande = useRef<HTMLCanvasElement>(null);
  const atores = useRef<Ator[]>([]);
  const vistos = useRef(new Set<string>());
  const desde = useRef(Date.now() - 2 * 60 * 1000); // não repete o que passou com o app fechado
  const [zoom, setZoom] = useState(false);

  useEffect(() => {
    let atraso = 0;
    for (const e of [...feed].reverse()) {
      const chave = `${e.t}|${e.msg}`;
      if (e.t < desde.current || vistos.current.has(chave)) continue;
      vistos.current.add(chave);
      if (atores.current.length >= 14) continue;
      const entrou = e.msg.match(/^(\d+) visitantes? entr/);
      const vendas = feed.filter((x) => x.t === e.t && x.msg.startsWith('✅')).length;
      if (entrou) {
        for (let i = 0; i < Math.min(Number(entrou[1]), 8); i++) atores.current.push(cliente(i < vendas, (atraso += 1.4)));
      } else if (e.msg.startsWith('Repositor')) {
        const v = sorteio(VITRINES);
        atores.current.push({ s: 3, pos: [2.4, 7], espera: 0, carga: true, rota: [...PORTA_ESTOQUE, [5, v[1]], v], aoChegar: (a) => {
          a.carga = false; a.espera = 2; a.rota = [[5, v[1]], ...[...PORTA_ESTOQUE].reverse(), [2.4, 7]]; a.aoChegar = undefined;
        } });
      } else if (e.msg.startsWith('Comprador') && e.msg.includes('comprou')) {
        atores.current.push({ s: 4, pos: DESCANSO, espera: 0, carga: false, rota: [...PORTA_EQUIPE, ENTRADA], aoChegar: (a) => {
          a.carga = true; a.espera = 3; a.aoChegar = undefined;
          a.rota = [[4.5, 0], ...[...PORTA_ESTOQUE].reverse(), [2.4, 7]];
        } });
      }
    }
  }, [feed]);

  useEffect(() => {
    const imgs: Record<string, HTMLImageElement> = {};
    for (const n of ['cena', ...Object.keys(cena.quadros)]) (imgs[n] = new Image()).src = `/loja3d/${n}.png`;
    let antes = performance.now();
    let id = 0;
    const desenhar = (agora: number) => {
      const dt = Math.min((agora - antes) / 1000, 0.1);
      antes = agora;
      for (const a of atores.current) {
        if (a.espera > 0) { a.espera -= dt; continue; }
        const alvo = a.rota[0];
        if (!alvo) continue;
        const dx = alvo[0] - a.pos[0], dz = alvo[1] - a.pos[1], d = Math.hypot(dx, dz), passo = 2.2 * dt;
        if (d <= passo) {
          a.pos = alvo;
          a.rota = a.rota.slice(1);
          if (alvo === BALCAO || VITRINES.includes(alvo)) a.espera = 1.5;
          if (!a.rota.length) a.aoChegar?.(a);
        } else a.pos = [a.pos[0] + (dx / d) * passo, a.pos[1] + (dz / d) * passo];
      }
      atores.current = atores.current.filter((a) => a.rota.length);
      const fora = (s: number) => !atores.current.some((a) => a.s === s);
      const parados: Ator[] = [
        ['repositor', 3, [2.4, 7]], ['comprador', 4, DESCANSO], ['vendedor', 5, [7.8, 3.8]],
      ].filter(([f, s]) => funcoes.includes(f as string) && fora(s as number))
        .map(([, s, pos]) => ({ s: s as number, pos: pos as P, rota: [], espera: 1, carga: false }));
      const fila = [...parados, ...atores.current.filter((a) => !(a.s < 3 && a.espera > 0 && a.pos === ENTRADA))]
        .map((a) => ({ a, x: cena.o[0] + a.pos[0] * cena.x[0] + a.pos[1] * cena.z[0], y: cena.o[1] + a.pos[0] * cena.x[1] + a.pos[1] * cena.z[1] }))
        .sort((p, q) => p.y - q.y);
      for (const c of [tela.current, grande.current]) {
        const g = c?.getContext('2d');
        if (!g || !imgs.cena.complete) continue;
        g.drawImage(imgs.cena, 0, 0);
        for (const { a, x, y } of fila) {
          const anda = a.espera <= 0 && a.rota.length > 0;
          const n = `s${a.s}_${anda ? Math.floor(agora / 180) % 2 : 0}_${a.carga ? 1 : 0}`;
          const [ax, ay] = (cena.quadros as unknown as Record<string, P>)[n];
          if (imgs[n].complete) g.drawImage(imgs[n], x - ax, y - ay);
        }
      }
      id = requestAnimationFrame(desenhar);
    };
    id = requestAnimationFrame(desenhar);
    return () => cancelAnimationFrame(id);
  }, [funcoes]);

  return (
    <>
      <canvas ref={tela} width={cena.w} height={cena.h} onClick={() => setZoom(true)} aria-label="Ampliar a loja em 3D" role="button" className="w-full" />
      {zoom && (
        <div className="fixed inset-0 z-[100] overflow-auto bg-gray-100"
          // abre o zoom centralizado na loja
          ref={(el) => { if (el && !el.dataset.centro) { el.dataset.centro = '1'; el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2; } }}>
          <canvas ref={grande} width={cena.w} height={cena.h} className="my-16 w-[250%] max-w-none" />
          <button onClick={() => setZoom(false)} aria-label="Fechar" className="fixed right-4 top-4 h-11 w-11 rounded-full bg-white text-2xl text-[#9C27B0] shadow">×</button>
        </div>
      )}
    </>
  );
}
