'use client';

import { useState } from 'react';
import { registerPlugin } from '@capacitor/core';
import { STORE_KEY } from '@/lib/localdb';

const Backup = registerPlugin<{
  exportBackup(o: { name: string; data: string }): Promise<void>;
  importBackup(): Promise<{ data: string }>;
}>('Backup');

export default function BackupPanel() {
  const [msg, setMsg] = useState('');
  const [pending, setPending] = useState<string | null>(null);

  const exportar = async () => {
    try {
      const name = `ceolify-backup-${new Date().toISOString().slice(0, 10)}.json`;
      await Backup.exportBackup({ name, data: localStorage.getItem(STORE_KEY) ?? '{}' });
      setMsg('Backup salvo.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Falha ao salvar o backup.');
    }
  };

  const escolher = async () => {
    try {
      const { data } = await Backup.importBackup();
      if (!JSON.parse(data)?.users?.local) throw new Error('Arquivo não é um backup do CEO-lify.');
      setPending(data);
      setMsg('');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Falha ao ler o backup.');
    }
  };

  const restaurar = () => {
    localStorage.setItem(STORE_KEY, pending!);
    location.reload();
  };

  const btn = 'flex-1 rounded-xl border border-white/60 py-3 text-white text-sm';
  return (
    <div className="mt-6 space-y-3">
      <div className="flex gap-3">
        <button className={btn} onClick={exportar}>Fazer backup</button>
        <button className={btn} onClick={escolher}>Restaurar</button>
      </div>
      {pending && (
        <div className="rounded-xl bg-white p-4 text-sm text-gray-900">
          <p className="mb-3">Substituir o jogo atual por este backup?</p>
          <div className="flex gap-3">
            <button className="flex-1 py-2" onClick={() => setPending(null)}>Cancelar</button>
            <button className="flex-1 rounded-lg bg-[#9C27B0] py-2 text-white" onClick={restaurar}>Restaurar</button>
          </div>
        </div>
      )}
      <p className="text-white text-sm opacity-90">{msg || 'Na janela que abrir, escolha o Google Drive.'}</p>
    </div>
  );
}
