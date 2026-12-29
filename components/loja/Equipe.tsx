'use client';

import { useState } from 'react';
import { CATALOGO, type Loja } from '@/lib/produtos';
import {
  AREAS, ATRIBUTOS, CAMPANHAS, ESTRATEGIAS_COMPRA, ESTRATEGIAS_REPOSICAO, FUNCOES, ajustar, ajustes, maxEquipe, nivelDe, ordenados,
  type AreaId, type Estrategia, type Funcao, type Item, type Reposicao,
} from '@/lib/comercio';
import { Botao, Cartao, Linha, brl } from '@/components/loja/ui';

const CORES: Record<Funcao, string> = { comprador: '#2980B9', repositor: '#E67E22', vendedor: '#D35400', financeiro: '#16A085', marketing: '#8E44AD', caixa: '#2C3E50' };
const campo = 'w-full rounded-xl border border-gray-200 bg-white p-3 text-lg';

interface Props {
  empresa: any; equipe: any[]; itens: Item[];
  contratar: () => void; demitir: (id: string) => void; organizar: (area: AreaId) => void;
}

export default function Equipe({ empresa, equipe, itens, contratar, demitir, organizar }: Props) {
  const [aba, setAba] = useState<'pessoas' | 'funcoes'>('pessoas');
  const cfg = ajustes(empresa, equipe);
  const nome = (id: string) => CATALOGO[empresa.offerId as Loja].find((p) => p.id === id)!.nome;
  const tem = (f: Funcao) => equipe.some((e) => e.funcao === f);
  const alternar = (lista: string[], id: string) => (lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id]);
  const comprador = (m: object) => ajustar(empresa.id, 'comprador', { ...cfg.comprador, ...m });
  const marketing = (m: object) => ajustar(empresa.id, 'marketing', { ...cfg.marketing, ...m });
  const repositor = (area: AreaId, estrategia: Reposicao, ordem: string[]) => ajustar(empresa.id, 'repositor', { ...cfg.repositor, [area]: { estrategia, ordem } });
  const marca = (id: string, rotulo: string, marcado: boolean, mudar: () => void, travado = false) => (
    <label key={id} className="flex gap-3 py-1"><input type="checkbox" checked={marcado} disabled={travado} onChange={mudar} className="h-5 w-5 accent-[#9C27B0]" />{rotulo}</label>
  );

  const ajuste = (f: Funcao) => {
    if (f === 'comprador') return (
      <div className="mt-3 space-y-2">
        <label className="block">Estratégia
          <select className={campo} value={cfg.comprador.estrategia} onChange={(e) => comprador({ estrategia: e.target.value as Estrategia })}>
            {Object.entries(ESTRATEGIAS_COMPRA).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
          </select>
        </label>
        {cfg.comprador.estrategia === 'escolhidos' && (itens.length ? itens.map((i) => {
          const marcado = cfg.comprador.produtos.includes(i.productId);
          return marca(i.productId, nome(i.productId), marcado, () => comprador({ produtos: alternar(cfg.comprador.produtos, i.productId) }), !marcado && cfg.comprador.produtos.length >= 3);
        }) : <p className="text-gray-500">Compre um produto uma vez para poder escolhê-lo.</p>)}
        <label className="block">Caixa mínimo (R$)
          <input className={campo} inputMode="numeric" value={cfg.comprador.caixaMinimo} onChange={(e) => comprador({ caixaMinimo: Number(e.target.value.replace(/\D/g, '')) })} />
        </label>
      </div>
    );
    if (f === 'repositor') return AREAS.map((a) => {
      const estrategia = cfg.repositor[a.id]?.estrategia ?? 'ordem';
      const ids = ordenados(itens, a.id, cfg.repositor[a.id]?.ordem).map((i) => i.productId);
      const mover = (n: number, d: number) => {
        const nova = [...ids];
        [nova[n], nova[n + d]] = [nova[n + d], nova[n]];
        repositor(a.id, estrategia, nova);
      };
      return (
        <div key={a.id} className="mt-3 border-t border-gray-100 pt-3">
          <label className="block font-bold">{a.nome}
            <select className={campo} value={estrategia} onChange={(e) => repositor(a.id, e.target.value as Reposicao, ids)}>
              {Object.entries(ESTRATEGIAS_REPOSICAO).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
            </select>
          </label>
          {estrategia === 'ordem' && ids.map((id, n) => (
            <div key={id} className="flex items-center gap-2 py-1">
              <span className="flex-1">{n + 1}. {nome(id)}</span>
              <button aria-label={`Subir ${nome(id)}`} disabled={!n} onClick={() => mover(n, -1)} className="rounded-lg border px-4 py-2 disabled:opacity-30">▲</button>
              <button aria-label={`Descer ${nome(id)}`} disabled={n === ids.length - 1} onClick={() => mover(n, 1)} className="rounded-lg border px-4 py-2 disabled:opacity-30">▼</button>
            </div>
          ))}
          <button className="mt-1 text-[#9C27B0] underline" onClick={() => organizar(a.id)}>Organizar produtos desta área</button>
        </div>
      );
    });
    if (f === 'marketing') return (
      <div className="mt-3">
        {CAMPANHAS.filter((c) => c.tipo === 'Publicidade').map((c) => marca(c.id, `${c.nome} (sinal ${brl(c.sinal)})`, cfg.marketing.campanhas.includes(c.id), () => marketing({ campanhas: alternar(cfg.marketing.campanhas, c.id) })))}
        <label className="block">Prazo
          <select className={campo} value={cfg.marketing.prazo} onChange={(e) => marketing({ prazo: Number(e.target.value) })}>
            {[1, 2, 3].map((n) => <option key={n} value={n}>{n} rodada(s)</option>)}
          </select>
        </label>
      </div>
    );
    return null;
  };

  return (
    <>
      <div className="flex gap-3">
        <Botao leve={aba !== 'pessoas'} onClick={() => setAba('pessoas')}>Funcionários</Botao>
        <Botao leve={aba !== 'funcoes'} onClick={() => setAba('funcoes')}>Funções</Botao>
      </div>
      {aba === 'pessoas' ? (
        <>
          <button onClick={contratar} className="w-full rounded-xl border-2 border-dashed border-gray-300 py-6 text-lg text-gray-500">+ Contratar Funcionário</button>
          <p className="text-center text-gray-500">{equipe.length}/{maxEquipe(empresa)} vagas</p>
          {equipe.map((e) => {
            const n = nivelDe(e);
            const quem: string = e.nome ?? FUNCOES[e.funcao as Funcao].nome;
            return (
              <Cartao key={e.id}>
                <p className="flex justify-between text-xl font-bold">{quem}<span className="text-[#FFA500]">★ {n.estrelas.toFixed(1).replace('.', ',')}</span></p>
                <div className="my-3 flex gap-3">
                  <div className="flex w-28 flex-col items-center justify-center rounded-lg border border-gray-200 p-2 text-center text-sm">
                    <span className="mb-2 flex h-16 w-16 items-center justify-center rounded text-2xl text-white" style={{ background: CORES[e.funcao as Funcao] }}>{quem.slice(0, 2).toUpperCase()}</span>
                    {FUNCOES[e.funcao as Funcao].nome}
                  </div>
                  <div className="flex-1 text-sm">{ATRIBUTOS.map((a, i) => <Linha key={a} rotulo={a} valor={n.atributos[i]} />)}</div>
                </div>
                <Linha rotulo="Custo Mensal:" valor={<span className="text-green-600">{brl(n.custo)}</span>} />
                <button className="mt-2 self-start text-sm text-red-700 underline" onClick={() => demitir(e.id)}>Demitir</button>
              </Cartao>
            );
          })}
        </>
      ) : (
        <>
          {(Object.keys(FUNCOES) as Funcao[]).map((f) => (
            <Cartao key={f}>
              <p className="text-xl font-bold">{FUNCOES[f].nome}</p>
              <p className="text-gray-500">{FUNCOES[f].faz}</p>
              <p className={tem(f) ? 'text-green-600' : 'text-gray-400'}>{tem(f) ? 'Contratado' : 'Vaga aberta'}</p>
              {ajuste(f)}
            </Cartao>
          ))}
          <Cartao><p className="text-xl font-bold">Gerentes de Rede</p><p className="text-gray-500">Em breve, junto com a Rede de Negócios.</p></Cartao>
        </>
      )}
    </>
  );
}
