'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { App } from '@capacitor/app';
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { Botao, Cartao, Linha, Tela } from '@/components/loja/ui';

const Update = registerPlugin<{
  download(o: { url: string }): Promise<void>;
  install(): Promise<void>;
  addListener(e: 'progress', f: (d: { percent: number }) => void): Promise<PluginListenerHandle>;
}>('Update');

const RELEASES = 'https://api.github.com/repos/Sjos0/CEO-lify/releases?per_page=20';
const maior = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true }) > 0;

export default function Configuracoes() {
  const router = useRouter();
  const [versao, setVersao] = useState('');
  const [nova, setNova] = useState<{ versao: string; url: string } | null>(null);
  const [msg, setMsg] = useState('');
  const [procurando, setProcurando] = useState(false);
  const [percent, setPercent] = useState<number | null>(null);
  const [baixado, setBaixado] = useState(false);

  useEffect(() => {
    App.getInfo().then((i) => setVersao(i.version)).catch(() => setVersao(''));
  }, []);

  const procurar = async () => {
    setProcurando(true);
    setMsg('');
    try {
      const r = await fetch(RELEASES, { cache: 'no-store' });
      if (!r.ok) throw new Error(`GitHub respondeu ${r.status}. Tente mais tarde.`);
      let achada: { versao: string; url: string } | null = null;
      for (const rel of await r.json()) {
        const apk = rel.assets.find((a: any) => a.name.endsWith('.apk'));
        const v = rel.tag_name.replace(/^v/, '');
        if (!rel.draft && apk && (!achada || maior(v, achada.versao))) achada = { versao: v, url: apk.browser_download_url };
      }
      if (achada && versao && maior(achada.versao, versao)) setNova(achada);
      else setMsg(versao ? 'Você já está na versão mais recente.' : 'A atualização só funciona no app Android.');
    } catch (e) {
      setMsg(e instanceof Error && e.message.startsWith('GitHub') ? e.message : 'Sem conexão. Verifique a internet.');
    } finally {
      setProcurando(false);
    }
  };

  const instalar = async () => {
    try {
      await Update.install();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Falha ao instalar.');
    }
  };

  const baixar = async () => {
    setMsg('');
    setPercent(0);
    const ouvinte = await Update.addListener('progress', (d) => setPercent(d.percent));
    try {
      await Update.download({ url: nova!.url });
      setBaixado(true);
      setPercent(null);
      await instalar();
    } catch (e) {
      setPercent(null);
      setMsg(e instanceof Error ? e.message : 'Falha no download.');
    } finally {
      ouvinte.remove();
    }
  };

  return (
    <Tela titulo="Configurações" voltar={() => router.back()}>
      <Cartao><Linha rotulo="Versão instalada" valor={versao || '—'} /></Cartao>
      {nova ? (
        <>
          <Cartao><Linha rotulo="Nova versão" valor={nova.versao} /></Cartao>
          <Botao onClick={baixado ? instalar : baixar}>{baixado ? 'Instalar' : 'Baixar atualização'}</Botao>
        </>
      ) : (
        <Botao onClick={procurar}>{procurando ? 'Procurando...' : 'Procurar atualização'}</Botao>
      )}
      {msg && <p role="status" className="rounded-xl bg-purple-100 p-3">{msg}</p>}
      {percent !== null && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-6">
          <div className="w-full rounded-2xl bg-white p-5 text-center">
            <p className="text-xl font-bold">Baixando atualização</p>
            <div className="my-3 h-3 overflow-hidden rounded-full bg-gray-200">
              <div className="h-full bg-[#9C27B0]" style={{ width: `${percent}%` }} />
            </div>
            <p>{percent}%</p>
          </div>
        </div>
      )}
    </Tela>
  );
}
