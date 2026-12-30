'use client';

import { declaracao } from '@/lib/operacao/acoes-loja';
import type { Item } from '@/lib/dominio/tipos';
import { getCurrentRound } from '@/lib/gameLoop';
import { Cartao, Linha, brl } from '@/components/loja/ui';

export default function Declaracao({ empresa, itens, equipe, fechar }: { empresa: any; itens: Item[]; equipe: any[]; fechar: () => void }) {
  const d = declaracao(empresa, itens, equipe, getCurrentRound());
  const linha = (rotulo: string, v: number, saida?: boolean) => (
    <Linha rotulo={rotulo} valor={<span className={saida ? 'text-red-600' : 'text-green-700'}>{saida ? '-' : '+'}{brl(v)}</span>} />
  );
  return (
    <>
      <Cartao>
        <p className="mb-2 text-xl font-bold">Declaração de encerramento</p>
        <p className="mb-3 text-gray-500">{empresa.name}</p>
        <Linha rotulo="Investido (fundação, imóvel e obras)" valor={brl(d.investido)} />
        <Linha rotulo="Impostos e juros de encerramento (30%)" valor={<span className="text-red-600">-{brl(d.taxas)}</span>} />
        {linha('Devolvido do investimento', d.imovel)}
        {linha('Liquidação dos produtos (50% do custo)', d.estoque)}
        {linha('Caixa da loja', d.caixa)}
        {linha('Vendas a receber', d.receber)}
        {linha('Contas em aberto', d.contas, true)}
        {linha('Multas de contratos', d.multas, true)}
        <div className="mt-3 border-t border-gray-200 pt-3 text-lg">
          <Linha rotulo="Resultado na conta pessoal" valor={<span className={d.total < 0 ? 'text-red-600' : 'text-green-700'}>{d.total < 0 ? '-' : '+'}{brl(Math.abs(d.total))}</span>} />
        </div>
      </Cartao>
      <button onClick={fechar} className="w-full rounded-xl bg-red-600 py-3 text-lg font-bold text-white">
        {d.contas + d.multas > 0 ? 'Pagar dívidas e pedir falência' : 'Fechar a loja'}
      </button>
      <p className="text-center text-sm text-gray-500">Não dá para desfazer. Se a conta pessoal ficar negativa, o jogo trava até você cobrir o valor.</p>
    </>
  );
}
