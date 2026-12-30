'use client';

import { useState } from 'react';
import type { Conta } from '@/lib/dominio/tipos';
import { Cartao, brl } from '@/components/loja/ui';

export default function Contas({ contas, rodada, caixa, temAssistente, assistente, pagar }: {
  contas: Conta[]; rodada: number; caixa: number; temAssistente: boolean; assistente: () => void; pagar: (id: string) => void;
}) {
  const vencidas = contas.filter((x) => x.vence < rodada);
  const rodadas = [...new Set([rodada, rodada + 1, rodada + 2, ...contas.filter((x) => x.vence >= rodada).map((x) => x.vence)])].sort((a, b) => a - b);
  const [escolhida, setEscolhida] = useState<number>();
  // 0 representa a aba das vencidas
  const aba = escolhida ?? (vencidas.length ? 0 : (rodadas.find((r) => contas.some((x) => x.vence === r)) ?? rodada));
  const doAba = (r: number) => (r ? contas.filter((x) => x.vence === r) : vencidas);
  const soma = (l: Conta[]) => l.reduce((a, x) => a + x.valor, 0);
  const urgente = soma(contas.filter((x) => x.vence <= rodada + 1));
  const falta = urgente - caixa;

  return (
    <>
      <div className={`rounded-2xl border-2 p-4 ${falta > 0 || vencidas.length ? 'border-red-600 bg-red-50' : 'border-transparent bg-white shadow-sm'}`}>
        <p className="text-gray-600">A pagar até a rodada {rodada + 1}</p>
        <p className="text-3xl font-bold text-red-600">-{brl(urgente)}</p>
        {vencidas.length > 0 && <p className="font-bold text-red-700">{vencidas.length} conta(s) vencida(s): a equipe parou!</p>}
        {falta > 0 && <p className="font-bold text-red-700">Faltam {brl(falta)} no caixa da loja.</p>}
      </div>
      <div className="flex overflow-x-auto border-b border-gray-200">
        {(vencidas.length ? [0, ...rodadas] : rodadas).map((r) => (
          <button key={r} onClick={() => setEscolhida(r)} className={`shrink-0 border-b-4 px-4 py-3 font-bold ${aba === r ? 'border-[#9C27B0]' : 'border-transparent'} ${r ? '' : 'text-red-600'}`}>
            {r ? `Rodada ${r}` : `Vencidas (${vencidas.length})`}
          </button>
        ))}
      </div>
      <Cartao onClick={assistente}>
        <span className="flex justify-between text-lg font-bold">Assistente Financeiro<span>›</span></span>
        <span className="text-gray-500">{temAssistente ? 'Use o seu assistente financeiro para agilizar o pagamento de contas.' : 'Contrate um assistente financeiro para pagar tudo com 1 turno.'}</span>
      </Cartao>
      <div className="divide-y divide-gray-200 rounded-2xl bg-white px-3 shadow-sm">
        {doAba(aba).map((x) => (
          <div key={x.id} className="flex items-center gap-3 py-3">
            <span className="flex-1">{x.desc}</span>
            <span className="font-bold text-red-600">-{brl(x.valor)}</span>
            <button aria-label={`Pagar ${x.desc}`} onClick={() => pagar(x.id)} className="h-11 w-11 shrink-0 rounded-xl bg-[#9C27B0] text-2xl font-bold text-white active:scale-95">$</button>
          </div>
        ))}
        {!doAba(aba).length && <p className="py-4 text-center text-gray-500">Nenhuma conta nesta rodada.</p>}
      </div>
    </>
  );
}
