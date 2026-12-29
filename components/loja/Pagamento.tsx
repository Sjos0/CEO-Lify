'use client';

import { configurarPrazo, configurarRegras, regrasPrazo, taxaCartao, type Prazo } from '@/lib/comercio';
import { Cartao, Linha, brl } from '@/components/loja/ui';

const campo = 'mt-1 w-full rounded-xl border border-gray-200 bg-white p-3 text-lg font-normal';

export default function Pagamento({ loja, operador }: { loja: any; operador: boolean }) {
  const r = regrasPrazo(loja);
  const salvar = (v: Partial<Prazo>) => configurarRegras(loja.id, v);
  const cartao = r.meio !== 'crediario';
  const boleto = r.meio !== 'cartao';
  const opcao = <K extends keyof Prazo>(chave: K, titulo: string, opcoes: [Prazo[K], string][], ajuda: string) => (
    <label className="block font-bold">{titulo}
      <select className={campo} value={String(r[chave])} onChange={(e) => salvar({ [chave]: opcoes.find(([v]) => String(v) === e.target.value)![0] })}>
        {opcoes.map(([v, nome]) => <option key={String(v)} value={String(v)}>{nome}</option>)}
      </select>
      <span className="text-sm font-normal text-gray-500">{ajuda}</span>
    </label>
  );

  return (
    <>
      <Cartao>
        <label className="flex gap-3 text-lg font-bold">
          <input type="checkbox" className="h-6 w-6 accent-[#9C27B0]" disabled={!operador} checked={operador && !!loja.aPrazo} onChange={(e) => configurarPrazo(loja.id, e.target.checked)} />
          Aceitar vendas a prazo
        </label>
        <p className="mt-2 text-gray-500">{operador ? 'Vende mais, mas o dinheiro pode demorar a entrar.' : 'Exige um Operador de Caixa.'}</p>
      </Cartao>
      <Cartao>
        <div className="space-y-4">
          {opcao('pix', 'Aceitar Pix', [[true, 'Sim'], [false, 'Não']], 'Cai na hora e sem taxa. Sem Pix, alguns clientes desistem.')}
          {opcao('cartaoVista', 'Aceitar débito e crédito à vista', [[true, 'Sim'], [false, 'Não']], 'Cai na hora. Taxa: débito 1,5%, crédito 2,5%.')}
          {r.pix && opcao('descontoPix', 'Desconto no Pix', [0, 5, 10].map((n) => [n, n ? `${n}%` : 'Sem desconto']), 'Atrai mais pagamentos à vista.')}
        </div>
      </Cartao>
      {operador && loja.aPrazo && (
        <Cartao>
          <div className="space-y-4">
            {opcao('meio', 'Forma de parcelamento', [['ambos', 'Os dois (cliente escolhe)'], ['crediario', 'Crediário / boleto'], ['cartao', 'Cartão de crédito']],
              'Cartão: tem taxa, sem calote. Boleto: sem taxa, com risco de atraso e calote.')}
            {opcao('parcelas', 'Máximo de parcelas', [1, 2, 3, 6, 12].map((n) => [n, `${n}x`]), 'Uma parcela entra por rodada.')}
            {opcao('juros', 'Acréscimo ao cliente', [0, 5, 10, 15].map((n) => [n, `${n}%`]), 'Lucra mais, atrai menos.')}
            {opcao('entrada', 'Entrada mínima', [0, 30, 50].map((n) => [n, n ? `${n}%` : 'Sem entrada']), 'Parte paga na hora.')}
            {opcao('minima', 'Parcela mínima', [0, 10, 20, 50].map((n) => [n, n ? brl(n) : 'Sem mínimo']), 'Compras pequenas saem à vista.')}
            {opcao('limite', 'Teto de vendas a prazo', [20, 40, 60, 100].map((n) => [n, `${n}% das vendas`]), 'Protege o caixa. Há uma folga de R$ 50 por rodada.')}
            {boleto && opcao('credito', 'Análise de crédito', [['rigorosa', 'Só bons pagadores'], ['todos', 'Aceitar todos']], 'Aceitar todos vende mais a prazo e tem mais calote.')}
            {cartao && opcao('antecipar', 'Antecipar recebimento', [[false, 'Não, receber por parcela'], [true, 'Sim, receber na hora']], 'Antecipar aumenta a taxa.')}
            {cartao && opcao('repassar', 'Quem paga a taxa', [[false, 'A loja'], [true, 'O cliente']], 'Repassar encarece a compra.')}
          </div>
        </Cartao>
      )}
      <Cartao>
        {cartao && <Linha rotulo="Taxa da maquininha" valor={`${taxaCartao(r).toLocaleString('pt-BR')}%`} />}
        <Linha rotulo="Perdido em calotes" valor={brl(loja.calotes ?? 0)} />
      </Cartao>
    </>
  );
}
