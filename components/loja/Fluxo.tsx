'use client';

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import type { Fluxo } from '@/lib/dominio/tipos';
import { formatCompactMoney } from '@/lib/utils';

/** Receitas e despesas das últimas 3 rodadas, somando as lojas recebidas. */
export default function GraficoFluxo({ lojas, rodada }: { lojas: { fluxo?: Fluxo }[]; rodada: number }) {
  const dados = [rodada - 2, rodada - 1, rodada].filter((r) => r > 0).map((r) => ({
    nome: `Rodada ${r}`,
    Receitas: lojas.reduce((a, l) => a + (l.fluxo?.[r]?.receita ?? 0), 0),
    Despesas: lojas.reduce((a, l) => a + (l.fluxo?.[r]?.despesa ?? 0), 0),
  }));
  return (
    <div className="h-52 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={dados}>
          <CartesianGrid vertical={false} stroke="#eee" />
          <XAxis dataKey="nome" tick={{ fontSize: 12 }} />
          <YAxis width={56} tick={{ fontSize: 12 }} tickFormatter={(v) => formatCompactMoney(v).replace('R$ ', '')} />
          <Legend />
          <Bar dataKey="Receitas" fill="#00C21F" isAnimationActive={false} />
          <Bar dataKey="Despesas" fill="#FF0000" isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
