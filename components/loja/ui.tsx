'use client';

import { ArrowLeft } from 'lucide-react';
import type { Loja } from '@/lib/produtos';

export const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const Icone = ({ loja, id, t = 48 }: { loja: Loja; id: string; t?: number }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src={`/produtos/${loja}/${id}.png`} alt="" width={t} height={t} style={{ imageRendering: 'pixelated' }} />
);

export function Tela({ titulo, voltar, children }: { titulo: string; voltar: () => void; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#fdf6e3] pb-28 text-stone-900">
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b-4 border-amber-500 bg-[#14532d] p-4 text-white">
        <button aria-label="Voltar" className="rounded-lg bg-white/15 p-2" onClick={voltar}><ArrowLeft size={20} /></button>
        <h1 className="text-2xl font-bold">{titulo}</h1>
      </header>
      <main className="space-y-3 p-4">{children}</main>
    </div>
  );
}

export function Cartao({ onClick, children }: { onClick?: () => void; children: React.ReactNode }) {
  const c = 'w-full rounded-xl border-2 border-stone-800 bg-white p-4 text-left shadow-[0_4px_0_#292524]';
  return onClick ? <button className={`${c} active:translate-y-1 active:shadow-none`} onClick={onClick}>{children}</button> : <div className={c}>{children}</div>;
}

export const Botao = ({ children, onClick, leve }: { children: React.ReactNode; onClick: () => void; leve?: boolean }) => (
  <button onClick={onClick}
    className={`w-full rounded-xl border-2 border-stone-800 px-4 py-3 text-lg font-bold ${leve ? 'bg-white' : 'bg-amber-400'}`}>
    {children}
  </button>
);

export const Linha = ({ rotulo, valor }: { rotulo: string; valor: React.ReactNode }) => (
  <p className="flex justify-between gap-3"><span className="text-stone-500">{rotulo}</span><span className="font-bold">{valor}</span></p>
);

export const Barra = ({ usado, total }: { usado: number; total: number }) => (
  <div className="my-2 h-3 overflow-hidden rounded-full bg-stone-200">
    <div className="h-full bg-[#15803d] transition-all duration-500" style={{ width: `${Math.min(100, (usado / total) * 100)}%` }} />
  </div>
);
