'use client';
// Loja 3D (renderizada em Blood): só visualização, lê a atividade e nunca altera o jogo.
import { useEffect, useRef, useState } from 'react';
import cena from './cena3d.json';
import type { Evento } from '@/lib/dominio/tipos';
import { ENTRADA, equipe, eventos, novaCena, passo, type P } from '@/lib/loja3d/atores';

// Volumes do balcão (x0, x1, z0, z1, altura em m) redesenhados sobre quem está atrás dele.
const BALCAO_FRENTE = [[6.55, 9.25, 2.55, 3.25, 1.08], [8.3, 8.8, 2.7, 3.1, 1.58]];
const ALTURA = 44.7; // pixels por metro na vertical
const tela2d = (x: number, z: number, y = 0): P => [cena.o[0] + x * cena.x[0] + z * cena.z[0], cena.o[1] + x * cena.x[1] + z * cena.z[1] - y * ALTURA];

function cobrirComBalcao(g: CanvasRenderingContext2D, fundo: HTMLImageElement) {
  g.save();
  g.beginPath();
  for (const [x0, x1, z0, z1, h] of BALCAO_FRENTE) {
    const pontos = [tela2d(x0, z0), tela2d(x1, z0), tela2d(x1, z0, h), tela2d(x1, z1, h), tela2d(x0, z1, h), tela2d(x0, z1)];
    pontos.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
  }
  g.clip();
  g.drawImage(fundo, 0, 0);
  g.restore();
}

export default function Loja3D({ feed, funcoes }: { feed: Evento[]; funcoes: string[] }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const grande = useRef<HTMLCanvasElement>(null);
  const estado = useRef(novaCena());
  const vistos = useRef(new Set<string>());
  const desde = useRef(Date.now() - 2 * 60 * 1000); // não repete o que passou com o app fechado
  const [zoom, setZoom] = useState(false);

  useEffect(() => {
    equipe(estado.current, funcoes);
    const novos = [...feed].reverse().filter((e) => e.t >= desde.current && !vistos.current.has(`${e.t}|${e.msg}`));
    for (const e of novos) vistos.current.add(`${e.t}|${e.msg}`);
    eventos(estado.current, novos);
  }, [feed, funcoes]);

  useEffect(() => {
    const imgs: Record<string, HTMLImageElement> = {};
    for (const n of ['cena', ...Object.keys(cena.quadros)]) (imgs[n] = new Image()).src = `/loja3d/${n}.png`;
    let antes = performance.now();
    let id = 0;
    const desenhar = (agora: number) => {
      const dt = Math.min((agora - antes) / 1000, 0.1);
      antes = agora;
      passo(estado.current, dt);
      const fila = estado.current.atores
        .filter((a) => !(!a.funcao && a.espera > 0 && a.pos === ENTRADA))
        .map((a) => { const [x, y] = tela2d(a.pos[0], a.pos[1]); return { a, x, y }; })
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
          if (a.bebendo) { g.font = '26px sans-serif'; g.fillText('💧', x - 10, y - 96); }
          const [px, pz] = a.pos;
          if (px > 6 && pz > 3.2 && pz < 5) cobrirComBalcao(g, imgs.cena);
        }
      }
      id = requestAnimationFrame(desenhar);
    };
    id = requestAnimationFrame(desenhar);
    return () => cancelAnimationFrame(id);
  }, []);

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
