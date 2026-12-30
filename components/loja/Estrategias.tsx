'use client';

import { useState } from 'react';
import { CATALOGO, MARGEM_SUGERIDA, type Loja } from '@/lib/produtos';
import { AREAS, FORNECEDORES, ESTRATEGIAS_COMPRA, ESTRATEGIAS_REPOSICAO } from '@/lib/dominio/constantes';
import { ajustar } from '@/lib/operacao/acoes-equipe';
import { ajustes, ordenados } from '@/lib/dominio/regras';
import type { AreaId, Estrategia, Funcoes, Item, Reposicao } from '@/lib/dominio/tipos';

const campo = 'w-full rounded-xl border border-gray-200 bg-white p-3';
const EXPLICA: Record<Estrategia, string> = {
  vendidos: 'os produtos mais vendidos da loja', qualidade: 'os produtos de maior qualidade', equilibrado: 'o melhor custo x qualidade',
  menor: 'os produtos de menor custo', maior: 'os produtos de maior custo', escolhidos: 'só os até 3 produtos que você escolher',
};
const opcoes = (o: Record<string, string>) => Object.entries(o).map(([v, r]) => <option key={v} value={v}>{r}</option>);
const Confirmar = ({ mudou, onClick }: { mudou: boolean; onClick: () => void }) => (
  <button disabled={!mudou} onClick={onClick} className={`w-full rounded-xl py-4 text-lg font-bold uppercase text-white ${mudou ? 'bg-[#9C27B0]' : 'bg-gray-400'}`}>Confirmar</button>
);

export function ComprarMercadorias({ empresa, equipe, salvo }: { empresa: any; equipe: any[]; salvo: () => void }) {
  const [inicial] = useState(() => {
    const c = ajustes(empresa, equipe).comprador;
    return c.estrategia in ESTRATEGIAS_COMPRA ? c : { ...c, estrategia: 'vendidos' as Estrategia };
  });
  const [cfg, setCfg] = useState(inicial);
  return (
    <>
      <p className="text-lg font-bold">Estratégia de Compra:</p>
      <div className="grid grid-cols-2 items-center gap-3 border-b border-gray-200 pb-5">
        <select aria-label="Estratégia de compra" className={campo} value={cfg.estrategia} onChange={(e) => setCfg({ ...cfg, estrategia: e.target.value as Estrategia })}>{opcoes(ESTRATEGIAS_COMPRA)}</select>
        <p className="text-sm text-gray-500">O comprador priorizará {EXPLICA[cfg.estrategia]}.</p>
      </div>
      {cfg.estrategia === 'escolhidos' && (
        <div className="grid grid-cols-2 gap-2 border-b border-gray-200 pb-5">
          {CATALOGO[empresa.offerId as Loja].map((p) => {
            const marcado = cfg.produtos.includes(p.id);
            return (
              <label key={p.id} className="flex gap-2">
                <input type="checkbox" className="h-5 w-5 accent-[#9C27B0]" checked={marcado} disabled={!marcado && cfg.produtos.length >= 3}
                  onChange={() => setCfg({ ...cfg, produtos: marcado ? cfg.produtos.filter((x) => x !== p.id) : [...cfg.produtos, p.id] })} />
                {p.nome}
              </label>
            );
          })}
        </div>
      )}
      <p className="text-lg font-bold">Fornecedor:</p>
      <select aria-label="Fornecedor do comprador" className={campo} value={cfg.fornecedor ?? 'padrao'} onChange={(e) => setCfg({ ...cfg, fornecedor: e.target.value as Funcoes['comprador']['fornecedor'] })}>
        {opcoes({ ...Object.fromEntries(Object.entries(FORNECEDORES).map(([id, f]) => [id, f.nome])), misto: 'Misto' })}
      </select>
      <p className="text-lg font-bold">R$ Caixa Mínimo:</p>
      <div className="grid grid-cols-2 items-center gap-3 border-b border-gray-200 pb-5">
        <input aria-label="Caixa mínimo" className={campo} inputMode="numeric" value={cfg.caixaMinimo} onChange={(e) => setCfg({ ...cfg, caixaMinimo: Number(e.target.value.replace(/\D/g, '')) })} />
        <p className="text-sm text-gray-500">O comprador só compra com o saldo em caixa acima deste valor.</p>
      </div>
      <Confirmar mudou={JSON.stringify(cfg) !== JSON.stringify(inicial)} onClick={async () => { await ajustar(empresa.id, 'comprador', cfg); salvo(); }} />
    </>
  );
}

export function ReporMercadorias({ empresa, itens, salvo, organizar }: { empresa: any; itens: Item[]; salvo: () => void; organizar: (a: AreaId) => void }) {
  const loja = empresa.offerId as Loja;
  const [inicial] = useState<Funcoes['repositor']>(() => ajustes(empresa).repositor);
  const [cfg, setCfg] = useState(inicial);
  const [aberto, setAberto] = useState('');
  const [min, max] = MARGEM_SUGERIDA[loja];
  const nome = (id: string) => CATALOGO[loja].find((p) => p.id === id)!.nome;
  const de = (a: AreaId) => {
    const e = cfg[a]?.estrategia ?? 'ordem';
    return { estrategia: e in ESTRATEGIAS_REPOSICAO ? e : ('ordem' as Reposicao), ids: ordenados(itens, a, cfg[a]?.ordem).map((i) => i.productId) };
  };
  const mudar = (a: AreaId, estrategia: Reposicao, ordem: string[]) => setCfg({ ...cfg, [a]: { estrategia, ordem } });
  const margem = (id: string, v: string) => {
    const margens = { ...cfg.margens };
    if (v) margens[id] = Number(v);
    else delete margens[id];
    setCfg({ ...cfg, margens });
  };
  return (
    <>
      <p className="text-gray-600">Defina abaixo a estratégia preferencial de reposição para cada área de venda da sua loja:</p>
      <div className="grid grid-cols-2 gap-px border-b border-gray-200 bg-gray-200">
        {AREAS.map((a) => (
          <label key={a.id} className="block bg-gray-100 py-3 pr-2 text-lg font-bold even:pl-3">{a.nome}:
            <select className={`${campo} mt-2 !px-1 text-sm font-normal`} value={de(a.id).estrategia} onChange={(e) => mudar(a.id, e.target.value as Reposicao, de(a.id).ids)}>{opcoes(ESTRATEGIAS_REPOSICAO)}</select>
          </label>
        ))}
      </div>
      {AREAS.filter((a) => de(a.id).estrategia === 'ordem' && de(a.id).ids.length).map((a) => {
        const { ids } = de(a.id);
        const mover = (n: number, d: number) => {
          const nova = [...ids];
          [nova[n], nova[n + d]] = [nova[n + d], nova[n]];
          mudar(a.id, 'ordem', nova);
        };
        return (
          <div key={a.id}>
            <p className="font-bold">Ordem em {a.nome}</p>
            {ids.map((id, n) => (
              <div key={id} className="flex items-center gap-2 py-1">
                <span className="flex-1">{n + 1}. {nome(id)}</span>
                <button aria-label={`Subir ${nome(id)}`} disabled={!n} onClick={() => mover(n, -1)} className="rounded-lg border bg-white px-4 py-2 disabled:opacity-30">▲</button>
                <button aria-label={`Descer ${nome(id)}`} disabled={n === ids.length - 1} onClick={() => mover(n, 1)} className="rounded-lg border bg-white px-4 py-2 disabled:opacity-30">▼</button>
              </div>
            ))}
            <button className="text-[#9C27B0] underline" onClick={() => organizar(a.id)}>Organizar produtos desta área</button>
          </div>
        );
      })}
      <p className="pt-3 text-gray-600">Selecione as margens dos produtos:</p>
      {CATALOGO[loja].map((p) => (
        <div key={p.id} className="rounded-xl bg-white p-4 shadow">
          <button className="flex w-full justify-between text-lg font-bold" onClick={() => setAberto(aberto === p.id ? '' : p.id)}>
            {p.nome}<span>{cfg.margens?.[p.id] !== undefined && `${cfg.margens[p.id]}% `}{aberto === p.id ? '⌄' : '›'}</span>
          </button>
          {aberto === p.id && (
            <select aria-label={`Margem de ${p.nome}`} className={`${campo} mt-3`} value={cfg.margens?.[p.id] ?? ''} onChange={(e) => margem(p.id, e.target.value)}>
              <option value="">A mesma do mostruário</option>
              {Array.from({ length: max - min + 1 }, (_, n) => min + n).map((m) => <option key={m} value={m}>{m}% (fixa)</option>)}
            </select>
          )}
        </div>
      ))}
      <Confirmar mudou={JSON.stringify(cfg) !== JSON.stringify(inicial)} onClick={async () => { await ajustar(empresa.id, 'repositor', cfg); salvo(); }} />
    </>
  );
}
