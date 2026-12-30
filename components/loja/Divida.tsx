'use client';

import { useEffect, useState } from 'react';
import { BotaoAtualizacao } from '@/components/Atualizacao';
import Declaracao from '@/components/loja/Declaracao';
import { Botao, Cartao, Linha, brl } from '@/components/loja/ui';
import { db, collection, doc, getDocs, onSnapshot, query, where, writeBatch } from '@/lib/localdb';
import { fecharLoja } from '@/lib/operacao/acoes-loja';
import { normalizar } from '@/lib/dominio/regras';
import { sacarCaixa } from '@/lib/operacao/acoes-contas';

/** Única tela disponível enquanto a conta pessoal está negativa. */
export default function Divida({ userId, saldo }: { userId: string; saldo: number }) {
  const [lojas, setLojas] = useState<any[]>();
  const [itens, setItens] = useState<any[]>([]);
  const [equipe, setEquipe] = useState<any[]>([]);
  const [fechando, setFechando] = useState('');
  const [recomecar, setRecomecar] = useState(false);

  useEffect(() => {
    const ouvir = (col: string, set: (v: any[]) => void) =>
      onSnapshot(query(collection(db, col), where('ownerId', '==', userId)), (s) => set(s.docs.map((d) => ({ ...d.data(), id: d.id }))));
    const fim = [ouvir('companies', setLojas), ouvir('inventory', (v) => setItens(v.map((d) => normalizar(d, d.id)))), ouvir('employees', setEquipe)];
    return () => fim.forEach((f) => f());
  }, [userId]);

  const zerar = async () => {
    for (const col of ['emails', 'companies', 'inventory', 'employees', 'activity_logs']) {
      const s = await getDocs(query(collection(db, col), where('ownerId', '==', userId)));
      const batch = writeBatch(db);
      s.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', userId));
    await batch.commit();
    localStorage.removeItem('devRoundOverride');
    location.href = '/';
  };

  const alvo = lojas?.find((l) => l.id === fechando);
  return (
    <div className="min-h-screen space-y-3 bg-gray-100 p-4 text-gray-900">
      <div className="rounded-2xl border-2 border-red-600 bg-red-50 p-4">
        <p className="text-xl font-bold text-red-700">Conta pessoal no vermelho</p>
        <p className="text-3xl font-bold text-red-600">-{brl(-saldo)}</p>
        <p className="text-red-700">Nada mais funciona até você cobrir esse valor.</p>
      </div>
      {alvo ? (
        <>
          <Declaracao empresa={alvo} itens={itens.filter((i) => i.companyId === alvo.id)} equipe={equipe.filter((e) => e.companyId === alvo.id)}
            fechar={async () => { await fecharLoja(userId, alvo.id); setFechando(''); }} />
          <Botao leve onClick={() => setFechando('')}>Voltar</Botao>
        </>
      ) : (
        lojas?.map((l) => (
          <Cartao key={l.id}>
            <p className="text-lg font-bold">{l.name}</p>
            <div className="mb-2"><Linha rotulo="Caixa da loja" valor={brl(l.companyCash ?? 0)} /></div>
            <div className="space-y-2">
              {l.companyCash > 0 && <Botao onClick={() => sacarCaixa(userId, l.id)}>Retirar o caixa</Botao>}
              <Botao leve onClick={() => setFechando(l.id)}>Vender ou fechar</Botao>
            </div>
          </Cartao>
        ))
      )}
      {lojas && !alvo && (
        recomecar
          ? <button onClick={zerar} className="w-full rounded-xl bg-red-600 py-3 text-lg font-bold text-white">Confirmar: apagar tudo</button>
          : <Botao leve onClick={() => setRecomecar(true)}>Recomeçar do zero</Botao>
      )}
      <BotaoAtualizacao />
    </div>
  );
}
