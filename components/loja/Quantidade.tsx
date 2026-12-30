'use client';

import { limitarQtd } from '@/lib/dominio/regras';
import { Botao } from '@/components/loja/ui';

/** Seletor de quantidade: os passos nunca saem do intervalo de 0 a `max`. */
export default function Quantidade({ valor, max, mudar }: { valor: number; max: number; mudar: (v: number) => void }) {
  const passo = (n: number) => (
    <Botao key={n} leve desativado={n > 0 ? valor >= max : valor <= 0} onClick={() => mudar(limitarQtd(valor + n, max))}>{n > 0 ? `+${n}` : n}</Botao>
  );
  return (
    <div className="flex items-center gap-2">
      {[-10, -1].map(passo)}
      <span className="min-w-16 text-center text-3xl font-bold">{valor}</span>
      {[1, 10].map(passo)}
    </div>
  );
}
