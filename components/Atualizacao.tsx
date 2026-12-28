'use client';

import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { RefreshCw } from 'lucide-react';
import { Update, procurarAtualizacao, type Versao } from '@/lib/atualizacao';

/** Pop-up com download e instalação da versão nova. */
function PopupVersao({ nova, fechar }: { nova: Versao; fechar: () => void }) {
  const [percent, setPercent] = useState<number | null>(null);
  const [baixado, setBaixado] = useState(false);
  const [erro, setErro] = useState('');

  const instalar = () => Update.install().catch((e) => setErro(e.message));
  const baixar = async () => {
    setErro('');
    setPercent(0);
    const ouvinte = await Update.addListener('progress', (d) => setPercent(d.percent));
    try {
      await Update.download({ url: nova.url });
      setBaixado(true);
      await instalar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha no download.');
    } finally {
      setPercent(null);
      ouvinte.remove();
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-6">
      <div className="w-full max-w-sm space-y-3 rounded-3xl bg-white p-6 text-center text-gray-900">
        <p className="text-2xl font-bold">Versão {nova.versao} disponível</p>
        {percent !== null ? (
          <>
            <div className="h-3 overflow-hidden rounded-full bg-gray-200">
              <div className="h-full bg-[#9C27B0]" style={{ width: `${percent}%` }} />
            </div>
            <p>Baixando... {percent}%</p>
          </>
        ) : (
          <>
            {erro && <p className="rounded-xl bg-purple-100 p-3">{erro}</p>}
            <button className="w-full rounded-xl bg-[#9C27B0] py-3 font-bold text-white" onClick={baixado ? instalar : baixar}>
              {baixado ? 'Instalar' : 'Baixar atualização'}
            </button>
            <button className="w-full py-2 text-gray-500" onClick={fechar}>Depois</button>
          </>
        )}
      </div>
    </div>
  );
}

/** Verificação automática ao abrir o jogo. Sem internet, não incomoda. */
export function AtualizacaoAutomatica() {
  const [nova, setNova] = useState<Versao | null>(null);
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    procurarAtualizacao().then((r) => setNova(r.nova)).catch(() => {});
  }, []);
  return nova ? <PopupVersao nova={nova} fechar={() => setNova(null)} /> : null;
}

/** Botão discreto da gaveta Configurações. */
export function BotaoAtualizacao() {
  const [nova, setNova] = useState<Versao | null>(null);
  const [msg, setMsg] = useState('');
  const [procurando, setProcurando] = useState(false);

  const procurar = async () => {
    setProcurando(true);
    setMsg('');
    try {
      const r = await procurarAtualizacao();
      setNova(r.nova);
      if (!r.nova) setMsg(`Você já está na versão mais recente (${r.atual}).`);
    } catch (e) {
      setMsg(e instanceof TypeError ? 'Sem conexão. Verifique a internet.' : (e as Error).message);
    } finally {
      setProcurando(false);
    }
  };

  return (
    <div className="mb-4 text-center">
      <button onClick={procurar} disabled={procurando}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-gray-200 py-3 text-[#9C27B0]">
        <RefreshCw size={18} className={procurando ? 'animate-spin' : ''} />
        {procurando ? 'Procurando...' : 'Buscar atualização'}
      </button>
      {msg && <p role="status" className="mt-2 text-sm text-gray-500">{msg}</p>}
      {nova && <PopupVersao nova={nova} fechar={() => setNova(null)} />}
    </div>
  );
}
