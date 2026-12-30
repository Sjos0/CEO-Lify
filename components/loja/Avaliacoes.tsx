'use client';

import type { Avaliacao } from '@/lib/comercio';
import { Cartao } from '@/components/loja/ui';

/** A lista já vem do mais recente para o mais antigo. */
export default function Avaliacoes({ lista }: { lista: Avaliacao[] }) {
  if (!lista.length) return <p>Nenhuma avaliação ainda. Elas chegam com os próximos visitantes.</p>;
  return (
    <>
      {lista.map((a, n) => (
        <Cartao key={`${a.t}-${a.visitante}-${n}`}>
          <p className="text-lg font-bold">{a.comprou ? '✅ Comprou' : '❌ Não comprou'} · {a.visitante}</p>
          <p className="mb-2 text-sm text-gray-500">{new Date(a.t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</p>
          {a.motivo && <p><b>Motivo:</b> {a.motivo}</p>}
          <p><b>👍 Gostou:</b> {a.gostou}</p>
          <p><b>👎 Não gostou:</b> {a.naoGostou}</p>
          <p><b>🔎 Falta:</b> {a.faltou}</p>
        </Cartao>
      ))}
    </>
  );
}
