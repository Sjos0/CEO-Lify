'use client';

import { configurarPrazo, configurarRegras } from '@/lib/operacao/acoes-loja';
import { regrasPrazo } from '@/lib/dominio/regras';
import type { Prazo } from '@/lib/dominio/tipos';
import { Cartao, Linha, brl } from '@/components/loja/ui';

const campo = 'mt-1 w-full rounded-xl border border-gray-200 bg-white p-3 text-lg font-normal';
const caixa = 'h-6 w-6 shrink-0 accent-[#9C27B0]';

/** Seção que abre e fecha ao tocar no título. */
function Secao({ titulo, resumo, children }: { titulo: string; resumo: string; children: React.ReactNode }) {
  return (
    <Cartao>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
          <span><span className="block text-xl font-bold">{titulo}</span><span className="block text-sm text-gray-500">{resumo}</span></span>
          <span className="text-2xl transition-transform group-open:rotate-90">›</span>
        </summary>
        <div className="mt-4 space-y-4">{children}</div>
      </details>
    </Cartao>
  );
}

export default function Pagamento({ loja, operador }: { loja: any; operador: boolean }) {
  const r = regrasPrazo(loja);
  const salvar = (v: Partial<Prazo>) => configurarRegras(loja.id, v);
  const parcela = operador && !!loja.aPrazo;

  const marcar = (chave: 'dinheiro' | 'pix' | 'debito' | 'credito' | 'parcCartao' | 'boleto' | 'antecipar', titulo: string, ajuda: string) => (
    <label className="flex gap-3 text-lg font-bold">
      <input type="checkbox" className={caixa} checked={r[chave]} onChange={(e) => salvar({ [chave]: e.target.checked })} />
      <span>{titulo}<span className="block text-sm font-normal text-gray-500">{ajuda}</span></span>
    </label>
  );
  const opcao = <K extends keyof Prazo>(chave: K, titulo: string, opcoes: [Prazo[K], string][], ajuda: string) => (
    <label className="block font-bold">{titulo}
      <select className={campo} value={String(r[chave])} onChange={(e) => salvar({ [chave]: opcoes.find(([v]) => String(v) === e.target.value)![0] })}>
        {opcoes.map(([v, nome]) => <option key={String(v)} value={String(v)}>{nome}</option>)}
      </select>
      <span className="text-sm font-normal text-gray-500">{ajuda}</span>
    </label>
  );
  const taxa = (chave: 'taxaDebito' | 'taxaCredito' | 'taxaParcelado' | 'taxaAntecipa' | 'taxaPorParcela', titulo: string) => (
    <label className="block font-bold">{titulo} (%)
      <input key={`${loja.id}-${r[chave]}`} className={campo} inputMode="decimal" defaultValue={String(r[chave]).replace('.', ',')}
        onBlur={(e) => {
          const n = Number(e.target.value.replace(',', '.'));
          if (e.target.value.trim() && n >= 0 && n <= 20) salvar({ [chave]: n });
          else e.target.value = String(r[chave]).replace('.', ',');
        }} />
    </label>
  );

  const aVista = [r.dinheiro && 'Dinheiro', r.pix && 'Pix', r.debito && 'Débito', r.credito && 'Crédito'].filter(Boolean).join(', ');
  const aPrazo = [r.parcCartao && 'Cartão', r.boleto && 'Boleto'].filter(Boolean).join(' e ');

  return (
    <>
      <Secao titulo="Pagamento à vista" resumo={aVista || 'Nenhuma forma: ninguém paga à vista'}>
        {marcar('dinheiro', 'Dinheiro', 'Cai na hora, sem taxa.')}
        {marcar('pix', 'Pix', 'Cai na hora, sem taxa.')}
        {marcar('debito', 'Cartão de débito', 'Cai na hora. O cliente paga a taxa.')}
        {marcar('credito', 'Cartão de crédito à vista', 'Cai na hora. O cliente paga a taxa.')}
        {r.pix && opcao('descontoPix', 'Desconto no Pix', [0, 5, 10].map((n) => [n, n ? `${n}%` : 'Sem desconto']), 'Atrai mais pagamentos no Pix.')}
      </Secao>

      <Secao titulo="Parcelamento" resumo={!operador ? 'Exige um Operador de Caixa' : parcela && aPrazo ? `${aPrazo} em até ${r.parcelas}x` : 'Desativado'}>
        <label className="flex gap-3 text-lg font-bold">
          <input type="checkbox" className={caixa} disabled={!operador} checked={parcela} onChange={(e) => configurarPrazo(loja.id, e.target.checked)} />
          Aceitar vendas a prazo
        </label>
        {parcela && (
          <>
            {marcar('parcCartao', 'Parcelado no cartão de crédito', 'Sem calote. O cliente paga a taxa.')}
            {marcar('boleto', 'Crediário / boleto', 'Sem taxa, com risco de atraso e calote.')}
            {opcao('parcelas', 'Máximo de parcelas', [1, 2, 3, 6, 12].map((n) => [n, `${n}x`]), 'Uma parcela entra por rodada.')}
            {opcao('juros', 'Acréscimo ao cliente', [0, 5, 10, 15].map((n) => [n, `${n}%`]), 'Lucra mais, atrai menos.')}
            {opcao('entrada', 'Entrada mínima', [0, 30, 50].map((n) => [n, n ? `${n}%` : 'Sem entrada']), 'Parte paga na hora.')}
            {opcao('minima', 'Parcela mínima', [0, 10, 20, 50].map((n) => [n, n ? brl(n) : 'Sem mínimo']), 'Compras pequenas saem à vista.')}
            {opcao('limite', 'Teto de vendas a prazo', [20, 40, 60, 100].map((n) => [n, `${n}% das vendas`]), 'Há uma folga de R$ 50 por rodada.')}
            {r.boleto && opcao('analise', 'Análise de crédito', [['rigorosa', 'Só bons pagadores'], ['todos', 'Aceitar todos']], 'Aceitar todos tem mais calote.')}
            {r.parcCartao && marcar('antecipar', 'Antecipar recebimento', 'Recebe tudo na hora, com taxa maior.')}
          </>
        )}
      </Secao>

      <Secao titulo="Taxas da maquininha" resumo={`Débito ${r.taxaDebito.toLocaleString('pt-BR')}% · Crédito ${r.taxaCredito.toLocaleString('pt-BR')}%`}>
        {taxa('taxaDebito', 'Débito')}
        {taxa('taxaCredito', 'Crédito à vista')}
        {taxa('taxaParcelado', 'Crédito parcelado')}
        {taxa('taxaAntecipa', 'Antecipação')}
        {taxa('taxaPorParcela', 'Antecipação, por parcela extra')}
        <p className="text-sm text-gray-500">Cobradas do cliente e somadas ao seu caixa. Taxa alta afasta. De 0 a 20%.</p>
      </Secao>

      <Cartao><Linha rotulo="Perdido em calotes" valor={brl(loja.calotes ?? 0)} /></Cartao>
    </>
  );
}
