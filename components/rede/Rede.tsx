'use client';

import FotoFuncionario from '@/components/loja/FotoFuncionario';
import { useState } from 'react';
import { ATRIBUTOS, FUNCOES } from '@/lib/dominio/constantes';
import { nivelDe, salarioDe } from '@/lib/dominio/regras';
import { GERENTES, MAX_FILIAIS, EFEITO, idsDaRede, nomeNaRede, papel } from '@/lib/dominio/rede';
import type { Funcao, Rede } from '@/lib/dominio/tipos';
import GraficoFluxo from '@/components/loja/Fluxo';
import { Botao, Cartao, Linha, brl } from '@/components/loja/ui';

export type RedeDoc = Rede & { id: string };
const campo = 'w-full rounded-xl border border-gray-200 bg-white p-3 text-lg';

/** Matriz no topo ligada a duas filiais. */
export const IconeRede = ({ t = 24 }: { t?: number }) => (
  <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
    <path d="M12 8v4M12 12l-6 5M12 12l6 5" />
    <circle cx="12" cy="5" r="2.5" fill="currentColor" />
    <circle cx="5" cy="19" r="2.5" />
    <circle cx="19" cy="19" r="2.5" />
  </svg>
);

export const Selos = ({ rede, atual, abrirLoja, gerenciar }: { rede: RedeDoc; atual: string; abrirLoja: (id: string) => void; gerenciar: () => void }) => (
  <div className="mt-1 flex gap-2 rounded-2xl bg-white p-3 shadow-sm">
    {idsDaRede(rede).map((id) => (
      <button key={id} aria-label={nomeNaRede(rede, id)} onClick={() => abrirLoja(id)}
        className={`h-11 w-11 rounded-full text-sm font-bold ${id === atual ? 'bg-[#9C27B0] text-white' : 'bg-gray-100'}`}>{papel(rede, id)}</button>
    ))}
    <button aria-label={`Gerenciar ${rede.nome}`} onClick={gerenciar} className="flex h-11 w-11 items-center justify-center rounded-full bg-gray-100"><IconeRede /></button>
  </div>
);

export function CriarRede({ lojas, criar }: { lojas: any[]; criar: (nome: string, matriz: string, filiais: string[]) => void }) {
  const [etapa, setEtapa] = useState(1);
  const [matriz, setMatriz] = useState('');
  const [filiais, setFiliais] = useState<string[]>(Array(MAX_FILIAIS).fill(''));
  const [nome, setNome] = useState('');
  const livres = lojas.filter((l) => !l.redeId);
  const de = (id: string) => lojas.find((l) => l.id === id);
  const escolhidas = filiais.filter(Boolean);
  const candidatas = livres.filter((l) => l.id !== matriz && l.offerId === de(matriz)?.offerId);
  const seletor = (rotulo: string, valor: string, opcoes: any[], mudar: (v: string) => void) => (
    <label key={rotulo} className="block font-bold">{rotulo}
      <select className={campo} value={valor} onChange={(e) => mudar(e.target.value)}>
        <option value="">—</option>
        {opcoes.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
      </select>
    </label>
  );
  const previa: RedeDoc = { id: '', ownerId: '', ramo: '', nome: nome.trim(), matrizId: matriz, filiaisIds: escolhidas };

  if (etapa === 3)
    return (
      <>
        <label className="block font-bold">Nomear Rede<input className={campo} maxLength={30} value={nome} onChange={(e) => setNome(e.target.value)} /></label>
        {idsDaRede(previa).map((id) => (
          <Cartao key={id}><p className="font-bold">{nomeNaRede(previa, id)}</p><p className="text-sm text-gray-500">Nome anterior: {de(id).name}</p></Cartao>
        ))}
        <Botao desativado={!nome.trim()} onClick={() => criar(nome, matriz, escolhidas)}>Criar rede</Botao>
        <Botao leve onClick={() => setEtapa(2)}>Voltar etapa</Botao>
      </>
    );
  return (
    <>
      <p>A Rede de Negócios é um conjunto de lojas do mesmo ramo, com uma Matriz e ao menos uma Filial. Ela tem gerentes próprios e um financeiro consolidado.</p>
      {seletor('Matriz:', matriz, livres, (v) => { setMatriz(v); setFiliais(Array(MAX_FILIAIS).fill('')); })}
      {etapa === 2 && filiais.map((f, n) => seletor(`Filial 0${n + 1}:`, f, candidatas.filter((l) => l.id === f || !filiais.includes(l.id)), (v) => setFiliais(filiais.map((x, k) => (k === n ? v : x)))))}
      {etapa === 2 && !candidatas.length && <p role="alert" className="rounded-xl bg-red-100 p-3 text-red-800">Não há outra loja livre deste ramo. Funde mais uma para criar a rede.</p>}
      <Botao desativado={etapa === 1 ? !matriz : !matriz || !escolhidas.length}
        onClick={() => { if (etapa === 1) setEtapa(2); else { setNome(de(matriz).name); setEtapa(3); } }}>Continuar</Botao>
    </>
  );
}

export function GerenciarRede({ rede, ramo, lojas, equipe, rodada, gerentes, renomear, dissolver }: {
  rede: RedeDoc; ramo: string; lojas: any[]; equipe: any[]; rodada: number;
  gerentes: () => void; renomear: (nome: string) => void; dissolver: () => void;
}) {
  const [nome, setNome] = useState('');
  const [certeza, setCerteza] = useState(false);
  const media = (j: number) => equipe.reduce((a, e) => a + 'DCBA'.indexOf(nivelDe(e).atributos[j]), 0) / equipe.length;
  return (
    <>
      <Cartao>
        <p className="text-xl font-bold">{rede.nome}</p>
        <p className="mb-3 text-gray-500">Rede de {ramo}</p>
        <Botao leve desativado onClick={() => {}}>Tempo real (em breve)</Botao>
      </Cartao>
      <Cartao onClick={gerentes}>
        <p className="mb-2 flex justify-between text-xl font-bold">Gerentes<span>›</span></p>
        <Linha rotulo="Pessoas" valor={`${equipe.length}/${GERENTES.length}`} />
        {ATRIBUTOS.map((a, j) => <Linha key={a} rotulo={a} valor={equipe.length ? 'DCBA'[Math.round(media(j))] : '-'} />)}
      </Cartao>
      <Cartao>
        <p className="mb-2 text-xl font-bold">Financeiro da rede</p>
        <GraficoFluxo lojas={lojas} rodada={rodada} />
        {lojas.map((l) => <Linha key={l.id} rotulo={nomeNaRede(rede, l.id)} valor={brl(l.companyCash ?? 0)} />)}
      </Cartao>
      <Cartao>
        <p className="font-bold">Nome da rede</p>
        <input aria-label="Novo nome da rede" className={campo} maxLength={30} placeholder={rede.nome} value={nome} onChange={(e) => setNome(e.target.value)} />
        <Botao leve desativado={!nome.trim()} onClick={() => { renomear(nome); setNome(''); }}>Renomear</Botao>
      </Cartao>
      {certeza ? (
        <Cartao>
          <p className="mb-2">Dissolver demite os gerentes. As lojas, o caixa e o estoque continuam como estão.</p>
          <Botao onClick={dissolver}>Sim, dissolver a rede</Botao>
          <Botao leve onClick={() => setCerteza(false)}>Cancelar</Botao>
        </Cartao>
      ) : <Botao leve onClick={() => setCerteza(true)}>Dissolver rede</Botao>}
    </>
  );
}

export function Gerentes({ matriz, equipe, contratar, demitir }: { matriz: any; equipe: any[]; contratar: (f: Funcao) => void; demitir: (id: string) => void }) {
  const pct = (v: number[]) => v.map((x) => `${Math.round(x * 100)}%`).join(' / ');
  const efeito: Record<string, string> = {
    gerenteFinanceiro: `Menos calote e atraso no boleto: ${pct(EFEITO.financeiro)}, conforme o nível.`,
    gerenteMarketing: `Mais visitantes nas lojas: ${pct(EFEITO.marketing)}, conforme o nível.`,
  };
  return (
    <>
      <p className="text-gray-500">O salário sai do caixa da matriz.</p>
      {GERENTES.map((f) => {
        const e = equipe.find((x) => x.funcao === f);
        return (
          <Cartao key={f}>
            <p className="text-xl font-bold">{FUNCOES[f].nome}</p>
            <p className="text-gray-500">{FUNCOES[f].faz}</p>
            <p className="mb-2 text-sm text-gray-500">{efeito[f]}</p>
            {e ? (
              <>
                {e.nome && <FotoFuncionario nome={e.nome} />}
                <Linha rotulo={`${e.nome} (★ ${nivelDe(e).estrelas})`} valor={`${brl(salarioDe(matriz, e))}/rodada`} />
                {matriz.retorno?.[f]?.ultimo !== undefined && <Linha rotulo="Gerou na última rodada:" valor={brl(matriz.retorno[f].ultimo)} />}
                <button className="mt-2 self-start text-sm text-red-700 underline" onClick={() => demitir(e.id)}>Demitir</button>
              </>
            ) : <button onClick={() => contratar(f)} className="w-full rounded-xl border-2 border-dashed border-gray-300 py-4 text-gray-500">+ Contratar Funcionário</button>}
          </Cartao>
        );
      })}
    </>
  );
}

export function Gaveta({ rede, atual, lojas, rodada, gerenciar }: { rede: RedeDoc; atual: string; lojas: any[]; rodada: number; gerenciar: () => void }) {
  return (
    <details className="rounded-2xl bg-white p-4 shadow-sm">
      <summary className="font-bold">Rede: {rede.nome} — {atual === rede.matrizId ? 'Matriz' : `Filial 0${rede.filiaisIds.indexOf(atual) + 1}`}</summary>
      <div className="mt-3 space-y-2">
        {lojas.filter((l) => l.id !== atual).map((l) => (
          <div key={l.id} className="border-t border-gray-100 pt-2">
            <p className="font-bold">{nomeNaRede(rede, l.id)}</p>
            <Linha rotulo="Caixa" valor={brl(l.companyCash ?? 0)} />
            <Linha rotulo="Vendas da rodada" valor={brl(l.fluxo?.[rodada]?.receita ?? 0)} />
          </div>
        ))}
        <Botao leve onClick={gerenciar}>Gerenciar Rede</Botao>
      </div>
    </details>
  );
}
