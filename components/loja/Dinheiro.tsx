'use client';

import { useEffect, useRef, useState } from 'react';
import { brl } from '@/components/loja/ui';

/** Valor em verde que conta até o novo saldo e mostra o que entrou. */
export default function Dinheiro({ valor }: { valor: number }) {
  const [mostrado, setMostrado] = useState(valor);
  const [ganho, setGanho] = useState<{ id: number; v: number }>();
  const atual = useRef(valor);
  const alvo = useRef(valor);
  useEffect(() => {
    const entrou = valor - alvo.current;
    alvo.current = valor;
    if (entrou > 0.005) setGanho({ id: Date.now(), v: entrou });
    const de = atual.current;
    const inicio = performance.now();
    const duracao = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900;
    let quadro = 0;
    const passo = (agora: number) => {
      const p = duracao ? Math.min(1, (agora - inicio) / duracao) : 1;
      atual.current = de + (valor - de) * p;
      setMostrado(atual.current);
      if (p < 1) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [valor]);
  return (
    <span className="relative inline-block font-bold text-[#00891A]">
      {brl(mostrado)}
      {ganho && <span key={ganho.id} className="sobe pointer-events-none absolute -top-5 right-0 whitespace-nowrap rounded-full bg-white px-2 text-sm shadow">+{brl(ganho.v)}</span>}
    </span>
  );
}
