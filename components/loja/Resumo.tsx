'use client';

import { qualidadeDe } from '@/lib/dominio/regras';
import { CATALOGO, type Loja } from '@/lib/produtos';
import { precoVenda, separarLotes, somaCusto, naLoja } from '@/lib/dominio/regras';
import type { AreaId, Item } from '@/lib/dominio/tipos';
import { Cartao, Linha, brl } from '@/components/loja/ui';

const estrelasDe = (loja: Loja, i: Item) => qualidadeDe(i, CATALOGO[loja].find((p) => p.id === i.productId)!);
const nota = (n: number) => n.toFixed(1).replace('.', ',');

/** Cartão no modelo da referência: caixa com quantidade à esquerda, detalhes à direita. */
export function Painel({ titulo, caixa, legenda, estrelas, onClick, children }: {
  titulo: string; caixa: string; legenda: string; estrelas?: number; onClick: () => void; children: React.ReactNode;
}) {
  return (
    <Cartao onClick={onClick}>
      <span className="mb-3 flex justify-between text-xl font-bold">{titulo}<span>›</span></span>
      <div className="flex items-stretch gap-3">
        <div className="flex w-28 shrink-0 flex-col items-center justify-center rounded-lg border border-gray-200 p-2">
          <span className="text-lg">{caixa}</span>
          <span className="text-gray-500">{legenda}</span>
          {estrelas !== undefined && <span className="text-[#E69500]">★ {nota(estrelas)}</span>}
        </div>
        <div className="min-w-0 flex-1 text-sm">{children}</div>
      </div>
    </Cartao>
  );
}

/** Totais do que está exposto: na loja toda ou em uma área. */
export function exposto(loja: Loja, itens: Item[], area?: AreaId) {
  let qtd = 0, custo = 0, venda = 0, estrelas = 0;
  for (const i of itens)
    for (const [a, v] of Object.entries(i.areas)) {
      if (area && a !== area) continue;
      qtd += v!.qtd;
      // Na loja toda soma o custo real dos lotes expostos; por área usa o do lote à venda.
      const unit = !area && i.lotes ? somaCusto(separarLotes(i).loja) / naLoja(i) : i.cost;
      custo += v!.qtd * unit;
      venda += v!.qtd * precoVenda(unit, v!.margem);
      estrelas += v!.qtd * estrelasDe(loja, i);
    }
  return { qtd, custo, venda, estrelas: qtd ? estrelas / qtd : 0 };
}

export function Valores({ custo, venda }: { custo: number; venda: number }) {
  return (
    <>
      <Linha rotulo="Vr. Custo:" valor={<span className="text-green-700">{brl(custo)}</span>} />
      <Linha rotulo="Vr. Venda:" valor={<span className="text-green-700">{brl(venda)}</span>} />
      <Linha rotulo="Margem:" valor={<span className="text-blue-700">{(custo ? ((venda - custo) / custo) * 100 : 0).toFixed(2).replace('.', ',')}%</span>} />
      <Linha rotulo="Lucro:" valor={<span className="text-green-700">{brl(venda - custo)}</span>} />
    </>
  );
}

const CORES = ['#DC2626', '#E69500', '#1D4ED8', '#15803D', '#9C27B0']; // 1 a 5 estrelas

export function Estoque({ loja, itens, total, onClick }: { loja: Loja; itens: Item[]; total: number; onClick: () => void }) {
  const faixas = [0, 0, 0, 0, 0];
  let qtd = 0, custo = 0, estrelas = 0;
  for (const i of itens) {
    const padrao = CATALOGO[loja].find((p) => p.id === i.productId)!.estrelas;
    for (const l of separarLotes(i, padrao).estoque) {
      qtd += l.n;
      custo += l.n * l.c;
      estrelas += l.n * l.q;
      faixas[Math.min(5, Math.max(1, Math.floor(l.q))) - 1] += l.n;
    }
  }
  return (
    <Painel titulo="Estoque" caixa={`${qtd}/${total}`} legenda="Produtos" estrelas={qtd ? estrelas / qtd : 0} onClick={onClick}>
      <p className="font-bold">Qualidade:</p>
      <p className="flex gap-2 font-bold">{[5, 4, 3, 2, 1].map((n) => <span key={n} style={{ color: CORES[n - 1] }}>{n}★</span>)}</p>
      <div className="my-2 flex h-6 overflow-hidden rounded-md bg-gray-200">
        {[5, 4, 3, 2, 1].map((n) => faixas[n - 1] > 0 && (
          <span key={n} className="overflow-hidden text-center text-xs font-bold leading-6 text-white" style={{ width: `${(faixas[n - 1] / qtd) * 100}%`, background: CORES[n - 1] }}>
            {Math.round((faixas[n - 1] / qtd) * 100)}%
          </span>
        ))}
      </div>
      <Linha rotulo="Vr. Custo:" valor={<span className="text-green-700">{brl(custo)}</span>} />
    </Painel>
  );
}
