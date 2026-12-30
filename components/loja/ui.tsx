'use client';

import { ArrowLeft } from 'lucide-react';
import type { Loja } from '@/lib/produtos';

export const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const Icone = ({ loja, id, t = 48 }: { loja: Loja; id: string; t?: number }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src={`/produtos/${loja}/${id}.png`} alt="" width={t} height={t} style={{ imageRendering: 'pixelated' }} />
);

export function Tela({ titulo, voltar, direita, centralizar = !!direita, children }: { titulo: string; voltar: () => void; direita?: React.ReactNode; centralizar?: boolean; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-100 pb-28 text-gray-900">
      <header className="sticky top-0 z-10 flex items-center gap-3 bg-[#9C27B0] shadow-md p-4 text-white">
        <button aria-label="Voltar" className="rounded-lg bg-white/15 p-2" onClick={voltar}><ArrowLeft size={20} /></button>
        <h1 className={`text-2xl font-bold ${direita ? 'min-w-0 flex-1 truncate' : ''} ${centralizar ? 'text-center' : ''}`}>{titulo}</h1>
        {direita}
      </header>
      <main className="space-y-3 p-4">{children}</main>
    </div>
  );
}

export function Cartao({ onClick, children }: { onClick?: () => void; children: React.ReactNode }) {
  const c = 'flex h-full w-full flex-col items-stretch justify-start rounded-2xl bg-white p-4 text-left shadow-sm';
  return onClick ? <button className={`${c} active:scale-95`} onClick={onClick}>{children}</button> : <div className={c}>{children}</div>;
}

export const Botao = ({ children, onClick, leve, desativado }: { children: React.ReactNode; onClick: () => void; leve?: boolean; desativado?: boolean }) => (
  <button onClick={onClick} disabled={desativado}
    className={`w-full rounded-xl px-4 shadow-sm py-3 text-lg font-bold disabled:opacity-40 ${leve ? 'border border-gray-200 bg-white text-gray-800' : 'bg-[#9C27B0] text-white'}`}>
    {children}
  </button>
);

export const Linha = ({ rotulo, valor }: { rotulo: string; valor: React.ReactNode }) => (
  <p className="flex justify-between gap-3"><span className="text-gray-500">{rotulo}</span><span className="whitespace-nowrap font-bold">{valor}</span></p>
);

export const Barra = ({ usado, total }: { usado: number; total: number }) => (
  <div className="my-2 h-3 overflow-hidden rounded-full bg-gray-200">
    <div className="h-full bg-[#9C27B0] transition-all duration-500" style={{ width: `${Math.min(100, (usado / total) * 100)}%` }} />
  </div>
);
