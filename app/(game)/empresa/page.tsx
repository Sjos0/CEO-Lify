'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { db, collection, doc, query, where, onSnapshot } from '@/lib/localdb';
import { CATALOGO, MARGEM_SUGERIDA, type Loja, type Produto } from '@/lib/produtos';
import { CAPACIDADE, comprar, expor, transferir, precoVenda, type Item } from '@/lib/comercio';

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const Icone = ({ loja, id }: { loja: Loja; id: string }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src={`/produtos/${loja}/${id}.png`} alt="" width={48} height={48} style={{ imageRendering: 'pixelated' }} />
);
const campo = 'w-full rounded-lg border border-gray-300 p-2 text-gray-900';
const botao = 'rounded-lg bg-[#9C27B0] px-4 py-2 font-bold text-white';
const abas = ['Comprar', 'Estoque', 'Mostruário'] as const;

export default function EmpresaPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [empresas, setEmpresas] = useState<any[]>();
  const [todos, setTodos] = useState<Item[]>([]);
  const [turnos, setTurnos] = useState(0);
  const [atual, setAtual] = useState(0);
  const [aba, setAba] = useState<(typeof abas)[number]>('Comprar');
  const [aberto, setAberto] = useState('');
  const [qtd, setQtd] = useState('');
  const [margem, setMargem] = useState(0);
  const [valor, setValor] = useState('');
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (!user) return;
    const lista = (s: any) => s.docs.map((d: any) => ({ ...d.data(), id: d.id }));
    const u1 = onSnapshot(query(collection(db, 'companies'), where('ownerId', '==', user.uid)), (s) => setEmpresas(lista(s)));
    const u2 = onSnapshot(query(collection(db, 'inventory'), where('ownerId', '==', user.uid)), (s) => setTodos(lista(s)));
    const u3 = onSnapshot(doc(db, 'users', user.uid), (s) => setTurnos(s.data()?.turns ?? 0));
    return () => { u1(); u2(); u3(); };
  }, [user]);

  if (!user || !empresas) return <div className="p-6 text-gray-500">Carregando...</div>;
  const empresa = empresas[atual] ?? empresas[0];
  const loja = empresa?.offerId as Loja;
  const itens = todos.filter((i) => i.companyId === empresa?.id);
  const produtos = CATALOGO[loja] ?? [];

  const agir = async (fn: () => Promise<void>) => {
    try {
      await fn();
      setErro('');
      setAberto('');
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha na operação.');
    }
  };
  const abrir = (id: string, q: number, m = 0) => {
    setAberto(aberto === id ? '' : id);
    setQtd(String(q));
    setMargem(m);
    setErro('');
  };

  const linha = (produto: Produto) => {
    const item = itens.find((i) => i.productId === produto.id);
    if (aba === 'Estoque' && !item?.stock) return null;
    if (aba === 'Mostruário' && !item?.shelf) return null;
    const n = Number(qtd);
    return (
      <div key={produto.id} className="rounded-xl bg-white p-3 shadow-sm">
        <button className="flex w-full items-center gap-3 text-left" onClick={() =>
          abrir(produto.id, aba === 'Comprar' ? 10 : item!.shelf || Math.min(item!.stock, 10), item?.margin || MARGEM_SUGERIDA[loja][0])}>
          <Icone loja={loja} id={produto.id} />
          <span className="flex-1">
            <span className="block font-bold text-gray-900">{produto.nome}</span>
            <span className="text-sm text-gray-500">★ {produto.estrelas} · custo {brl(produto.custo)}</span>
          </span>
          <span className="text-right text-sm text-gray-700">
            {aba === 'Comprar' && <>estoque {item?.stock ?? 0}</>}
            {aba === 'Estoque' && <>{item!.stock} un.</>}
            {aba === 'Mostruário' && <>{item!.shelf} un.<br />{brl(precoVenda(item!.cost, item!.margin))}</>}
          </span>
        </button>
        {aberto === produto.id && (
          <div className="mt-3 space-y-2 border-t pt-3 text-sm text-gray-700">
            <label className="block">{aba === 'Comprar' ? 'Quantidade a comprar' : 'Unidades no mostruário (0 retira)'}
              <input className={campo} inputMode="numeric" value={qtd} onChange={(e) => setQtd(e.target.value.replace(/\D/g, ''))} />
            </label>
            {aba !== 'Comprar' && (
              <label className="block">Margem {margem}% (sugerida {MARGEM_SUGERIDA[loja].join('–')}%) · venda {brl(precoVenda(produto.custo, margem))}
                <input className="w-full" type="range" min={0} max={80} value={margem} onChange={(e) => setMargem(Number(e.target.value))} />
              </label>
            )}
            <button className={botao} onClick={() => agir(() =>
              aba === 'Comprar' ? comprar(user.uid, empresa.id, produto, n, itens) : expor(user.uid, item!, n, margem, itens))}>
              {aba === 'Comprar' ? `Comprar por ${brl(produto.custo * n)}` : 'Confirmar'} · 1 turno
            </button>
          </div>
        )}
      </div>
    );
  };

  const linhas = produtos.map(linha).filter(Boolean);
  const noEstoque = itens.reduce((a, i) => a + i.stock, 0);
  const exposto = itens.reduce((a, i) => a + i.shelf, 0);

  return (
    <div className="min-h-screen bg-gray-100 pb-10">
      <div className="flex items-center gap-3 bg-[#9C27B0] p-5 text-white">
        <button aria-label="Voltar" className="rounded-full bg-white p-2 text-gray-800" onClick={() => router.push('/dashboard')}><ArrowLeft size={20} /></button>
        <h1 className="flex-1 text-center text-2xl font-bold">{empresa?.name ?? 'Negócios'}</h1>
        <button aria-label="Fundar empresa" className="rounded-full bg-white/20 px-3 py-1 text-2xl" onClick={() => router.push('/empresa/ofertas')}>+</button>
      </div>
      {!empresa ? (
        <p className="p-6 text-center text-gray-500">Toque em + para fundar seu primeiro negócio.</p>
      ) : (
        <div className="space-y-3 p-4">
          {empresas.length > 1 && (
            <select className={campo} value={atual} onChange={(e) => { setAtual(Number(e.target.value)); setAberto(''); }}>
              {empresas.map((e, i) => <option key={e.id} value={i}>{e.name}</option>)}
            </select>
          )}
          <div className="rounded-xl bg-white p-4 text-gray-800 shadow-sm">
            <p className="font-bold">Caixa: {brl(empresa.companyCash ?? 0)}</p>
            <p className="text-sm">Turnos: {turnos} · Estoque {noEstoque}/{CAPACIDADE} · Mostruário {exposto}/{CAPACIDADE}</p>
            <div className="mt-2 flex gap-2">
              <input className={campo} inputMode="numeric" placeholder="Valor" value={valor} onChange={(e) => setValor(e.target.value.replace(/\D/g, ''))} />
              <button className={botao} onClick={() => agir(async () => { await transferir(user.uid, empresa.id, Number(valor)); setValor(''); })}>Depositar</button>
              <button className={botao} onClick={() => agir(async () => { await transferir(user.uid, empresa.id, -Number(valor)); setValor(''); })}>Retirar</button>
            </div>
          </div>
          <div className="flex gap-2">
            {abas.map((a) => (
              <button key={a} onClick={() => { setAba(a); setAberto(''); setErro(''); }}
                className={`flex-1 rounded-lg py-2 font-bold ${aba === a ? 'bg-[#9C27B0] text-white' : 'bg-white text-gray-700'}`}>{a}</button>
            ))}
          </div>
          {erro && <p className="rounded-lg bg-red-100 p-3 text-red-700">{erro}</p>}
          {linhas.length ? linhas : <p className="p-4 text-center text-gray-500">{aba === 'Estoque' ? 'Estoque vazio. Compre produtos.' : 'Nada exposto. Abra o Estoque e exponha um produto.'}</p>}
        </div>
      )}
    </div>
  );
}
