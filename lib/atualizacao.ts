// Atualização pelo release do GitHub, baixada e instalada dentro do app.
import { App } from '@capacitor/app';
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export const Update = registerPlugin<{
  download(o: { url: string }): Promise<void>;
  install(): Promise<void>;
  addListener(e: 'progress', f: (d: { percent: number }) => void): Promise<PluginListenerHandle>;
}>('Update');

const RELEASES = 'https://api.github.com/repos/Sjos0/CEO-lify/releases?per_page=20';
const maior = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true }) > 0;
export interface Versao { versao: string; url: string }

/** Devolve a versão instalada e, se houver, a mais nova publicada. */
export async function procurarAtualizacao(): Promise<{ atual: string; nova: Versao | null }> {
  if (!Capacitor.isNativePlatform()) throw new Error('A atualização só funciona no app Android.');
  const atual = (await App.getInfo()).version;
  const r = await fetch(RELEASES, { cache: 'no-store' });
  if (!r.ok) throw new Error(`GitHub respondeu ${r.status}. Tente mais tarde.`);
  let nova: Versao | null = null;
  for (const rel of await r.json()) {
    const apk = rel.assets.find((a: any) => a.name.endsWith('.apk'));
    const v = rel.tag_name.replace(/^v/, '');
    if (!rel.draft && apk && maior(v, nova?.versao ?? atual)) nova = { versao: v, url: apk.browser_download_url };
  }
  return { atual, nova };
}
