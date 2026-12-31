'use client';
// Loja 3D (renderizada em Blood): só visualização, lê a atividade e nunca altera o jogo.
import { useEffect, useRef, useState } from 'react';
import cena from './cena3d.json';
import type { Evento } from '@/lib/dominio/tipos';
import { OCLUSORES } from '@/lib/loja3d/oclusores';
import { ENTRADA, equipe, eventos, novaCena, passo, sentado, type P } from '@/lib/loja3d/atores';

const ALTURA = 44.7; // pixels por metro na vertical
const tela2d = (x: number, z: number, y = 0): P => [cena.o[0] + x * cena.x[0] + z * cena.z[0], cena.o[1] + x * cena.x[1] + z * cena.z[1] - y * ALTURA];

/** Apaga do boneco o que um móvel ou parede à frente dele esconde. */
function esconder(g: CanvasRenderingContext2D, [px, pz]: P, ox: number, oy: number) {
  g.globalCompositeOperation = 'destination-out';
  for (const [x, z, w, d, h, y = 0] of OCLUSORES) {
    const x1 = x + w, z1 = z + d, y1 = y + h;
    if (!((x1 <= px && z < pz + 0.25) || (z1 <= pz && x < px + 0.25))) continue;
    g.beginPath();
    [tela2d(x, z, y), tela2d(x1, z, y), tela2d(x1, z, y1), tela2d(x1, z1, y1), tela2d(x, z1, y1), tela2d(x, z1, y)]
      .forEach(([a, b], i) => (i ? g.lineTo(a - ox, b - oy) : g.moveTo(a - ox, b - oy)));
    g.fill();
  }
  g.globalCompositeOperation = 'source-over';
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
    const camada = document.createElement('canvas');
    camada.width = camada.height = 160;
    const gc = camada.getContext('2d')!;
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
          const descansa = sentado(a);
          const n = `s${a.s}_${descansa ? 2 : anda ? Math.floor(agora / 180) % 2 : 0}_${a.carga ? 1 : 0}`;
          const [ax, ay] = (cena.quadros as unknown as Record<string, P>)[n];
          if (imgs[n].complete) {
            const ox = Math.round(x) - 80, oy = Math.round(y) - 130;
            gc.clearRect(0, 0, 160, 160);
            gc.drawImage(imgs[n], x - ax - ox, y - ay - oy);
            esconder(gc, a.pos, ox, oy);
            g.drawImage(camada, ox, oy);
          }
          if (a.bebendo) { g.font = '26px sans-serif'; g.fillText('💧', x - 10, y - 96); }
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
