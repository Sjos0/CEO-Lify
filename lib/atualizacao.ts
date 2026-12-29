// Atualização pelo release do GitHub, baixada e instalada dentro do app.
import { App } from '@capacitor/app';
import { Capacitor, CapacitorHttp, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export const Update = registerPlugin<{
  download(o: { url: string }): Promise<void>;
  install(): Promise<void>;
  addListener(e: 'progress', f: (d: { percent: number }) => void): Promise<PluginListenerHandle>;
}>('Update');

const RELEASES = 'https://api.github.com/repos/Sjos0/Counter/releases?per_page=20';
const maior = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true }) > 0;
export interface Versao { versao: string; url: string }

const REPO = 'https://github.com/Sjos0/Counter/releases';

/** Pela API: rápida, mas limitada a 60 consultas por hora por IP sem login. */
async function pelaApi(atual: string): Promise<Versao | null> {
  const r = await fetch(RELEASES, { cache: 'no-store' });
  if (!r.ok) throw new Error(`GitHub respondeu ${r.status}.`);
  let nova: Versao | null = null;
  for (const rel of await r.json()) {
    const apk = rel.assets.find((a: any) => a.name.endsWith('.apk'));
    const v = rel.tag_name.replace(/^v/, '');
    if (!rel.draft && apk && maior(v, nova?.versao ?? atual)) nova = { versao: v, url: apk.browser_download_url };
  }
  return nova;
}

/** Reserva: o feed do site, fora do limite da API. Usa o HTTP nativo porque o feed não libera CORS. */
async function peloFeed(atual: string): Promise<Versao | null> {
  const r = await CapacitorHttp.get({ url: `${REPO}.atom`, responseType: 'text' });
  if (r.status !== 200) throw new Error(`GitHub respondeu ${r.status}. Tente mais tarde.`);
  const versoes = [...String(r.data).matchAll(/\/releases\/tag\/v(\d+(?:\.\d+)*)"/g)]
    .map((m) => m[1])
    .filter((v) => maior(v, atual))
    .sort((a, b) => (maior(a, b) ? -1 : 1));
  // O feed mostra a tag antes de o APK ficar pronto: só oferece a que já tem o arquivo.
  for (const versao of versoes) {
    const url = `${REPO}/download/v${versao}/Counter.apk`;
    const apk = await CapacitorHttp.request({ method: 'HEAD', url });
    if (apk.status === 200) return { versao, url };
  }
  return null;
}

/** Devolve a versão instalada e, se houver, a mais nova publicada. */
export async function procurarAtualizacao(): Promise<{ atual: string; nova: Versao | null }> {
  if (!Capacitor.isNativePlatform()) throw new Error('A atualização só funciona no app Android.');
  const atual = (await App.getInfo()).version;
  const nova = await pelaApi(atual).catch(() => peloFeed(atual));
  return { atual, nova };
}
