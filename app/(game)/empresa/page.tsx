'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import PixelIcone from '@/components/loja/PixelIcone';
import { useAuth } from '@/hooks/useAuth';
import { db, collection, doc, query, where, onSnapshot } from '@/lib/localdb';
import { CATALOGO, CATEGORIAS, MARGEM_SUGERIDA, type Loja, type Produto } from '@/lib/produtos';
import {
  AREAS, CAPACIDADE, FUNCOES, MAX_EQUIPE, ajustarComprador, comprar, contratar, custoMensal, demitir, expor,
  naArea, naLoja, noEstoque, normalizar, precoVenda, transferir, type AreaId, type Estrategia, type Funcao, type Item,
} from '@/lib/comercio';
import { getCurrentRound } from '@/lib/gameLoop';
import { Barra, Botao, Cartao, Icone, Linha, Tela, brl } from '@/components/loja/ui';

type Rota =
  | { t: 'loja' | 'estoque' | 'comprar' | 'areas' | 'equipe' | 'contratar' | 'caixa' | 'atividade' }
  | { t: 'produto'; id: string } | { t: 'area' | 'escolher'; area: AreaId }
  | { t: 'expor'; area: AreaId; id: string };
interface Pedido { operacao: string; valor: number; fazer: () => Promise<void>; volta?: number }

const campo = 'w-full rounded-xl border border-gray-200 bg-white p-3 text-lg';

export default function EmpresaPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [empresas, setEmpresas] = useState<any[]>();
  const [todos, setTodos] = useState<Item[]>([]);
  const [equipeToda, setEquipe] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [turnos, setTurnos] = useState(0);
  const [atual, setAtual] = useState(0);
  const [pilha, setPilha] = useState<Rota[]>([{ t: 'loja' }]);
  const [qtd, setQtd] = useState(10);
  const [margem, setMargem] = useState(0);
  const [valor, setValor] = useState('');
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    if (!user) return;
    const ouvir = (col: string, set: (v: any[]) => void) =>
      onSnapshot(query(collection(db, col), where('ownerId', '==', user.uid)), (s) => set(s.docs.map((d) => ({ ...d.data(), id: d.id }))));
    const fim = [
      ouvir('companies', setEmpresas),
      ouvir('inventory', (v) => setTodos(v.map((d) => normalizar(d, d.id)))),
      ouvir('employees', setEquipe),
      ouvir('activity_logs', setLogs),
      onSnapshot(doc(db, 'users', user.uid), (s) => setTurnos(s.data()?.turns ?? 0)),
    ];
    return () => fim.forEach((f) => f());
  }, [user]);

  // O botão voltar do Android desfaz uma tela por vez.
  useEffect(() => {
    const voltou = () => {
      setPedido(null);
      setAviso('');
      setPilha((p) => (p.length > 1 ? p.slice(0, -1) : p));
    };
    window.addEventListener('popstate', voltou);
    return () => window.removeEventListener('popstate', voltou);
  }, []);

  if (!user || !empresas) return <div className="p-6">Carregando...</div>;
  const empresa = empresas[atual] ?? empresas[0];
  if (!empresa)
    return (
      <Tela titulo="Negócios" voltar={() => router.push('/dashboard')}>
        <p>Você ainda não tem uma loja.</p>
        <Botao onClick={() => router.push('/empresa/ofertas')}>Fundar loja</Botao>
      </Tela>
    );

  const loja = empresa.offerId as Loja;
  const itens = todos.filter((i) => i.companyId === empresa.id);
  const equipe = equipeToda.filter((e) => e.companyId === empresa.id);
  const rota = pilha[pilha.length - 1];
  const produto = (id: string) => CATALOGO[loja].find((p) => p.id === id)!;
  const item = (id: string) => itens.find((i) => i.productId === id);

  const ir = (r: Rota) => {
    history.pushState(null, '');
    setAviso('');
    setPilha((p) => [...p, r]);
  };
  const voltar = () => (pilha.length > 1 ? history.back() : router.push('/dashboard'));
  const confirmar = async () => {
    const p = pedido!;
    setPedido(null);
    try {
      await p.fazer();
      for (let i = 0; i < (p.volta ?? 0); i++) {
        history.back();
        await new Promise((r) => window.addEventListener('popstate', r, { once: true }));
      }
      setAviso('✓ Feito!');
    } catch (e) {
      setAviso(e instanceof Error ? e.message : 'Falha na operação.');
    }
  };

  const linhaProduto = (p: Produto, detalhe: React.ReactNode, onClick: () => void) => (
    <Cartao key={p.id} onClick={onClick}>
      <span className="flex items-center gap-3">
        <Icone loja={loja} id={p.id} />
        <span className="flex-1">
          <span className="block text-lg font-bold">{p.nome}</span>
          <span className="text-[#FFB400]">★ {p.estrelas}</span>
        </span>
        <span className="text-right">{detalhe}</span>
      </span>
    </Cartao>
  );
  const categorias = (mostrar: (p: Produto) => React.ReactNode) =>
    CATEGORIAS[loja].map(([nome, ids]) => {
      const linhas = ids.map((id) => mostrar(produto(id))).filter(Boolean);
      return linhas.length ? <section key={nome} className="space-y-3"><h2 className="text-xl font-bold">{nome}</h2>{linhas}</section> : null;
    });
  const passos = (max: number) => (
    <div className="flex items-center gap-2">
      {[-10, -1].map((n) => <Botao key={n} leve onClick={() => setQtd((q) => Math.max(0, q + n))}>{n}</Botao>)}
      <span className="min-w-16 text-center text-3xl font-bold">{qtd}</span>
      {[1, 10].map((n) => <Botao key={n} leve onClick={() => setQtd((q) => Math.min(max, q + n))}>+{n}</Botao>)}
    </div>
  );

  let titulo = empresa.name;
  let corpo: React.ReactNode = null;

  if (rota.t === 'loja') {
    const menu = [
      { t: 'areas', nome: 'Áreas de venda', info: `${itens.reduce((a, i) => a + naLoja(i), 0)}/150 expostos`, icone: 'areas' },
      { t: 'estoque', nome: 'Estoque', info: `${noEstoque(itens)}/${CAPACIDADE} guardados`, icone: 'estoque' },
      { t: 'equipe', nome: 'Equipe', info: `${equipe.length}/${MAX_EQUIPE} pessoas`, icone: 'equipe' },
      { t: 'caixa', nome: 'Caixa', info: brl(empresa.companyCash ?? 0), icone: 'caixa' },
      { t: 'atividade', nome: 'Atividade', info: 'Vendas e gastos', icone: 'atividade' },
    ] as const;
    corpo = (
      <>
        {empresas.length > 1 && (
          <select className={campo} value={atual} onChange={(e) => setAtual(Number(e.target.value))}>
            {empresas.map((e, i) => <option key={e.id} value={i}>{e.name}</option>)}
          </select>
        )}
        {empresa.divida > 0 && <p className="rounded-xl bg-red-100 p-3 text-red-800">Salários atrasados: {brl(empresa.divida)}. A equipe parou.</p>}
        <div className="grid grid-cols-2 gap-3">
          {menu.map(({ t, nome, info, icone }) => (
            <Cartao key={t} onClick={() => ir({ t })}>
              <span className="mb-2 block text-[#9C27B0]"><PixelIcone nome={icone} t={40} /></span>
              <span className="block text-xl font-bold">{nome}</span>
              <span className="text-gray-500">{info}</span>
            </Cartao>
          ))}
        </div>
        <Botao leve onClick={() => router.push('/empresa/ofertas')}>+ Fundar outra loja</Botao>
      </>
    );
  } else if (rota.t === 'estoque') {
    titulo = 'Estoque';
    const linhas = categorias((p) => {
      const i = item(p.id);
      return i?.stock ? linhaProduto(p, `${i.stock} un.`, () => ir({ t: 'areas' })) : null;
    });
    corpo = (
      <>
        <Barra usado={noEstoque(itens)} total={CAPACIDADE} />
        <Botao onClick={() => ir({ t: 'comprar' })}>+ Comprar produtos</Botao>
        {noEstoque(itens) ? linhas : <p>Estoque vazio.</p>}
      </>
    );
  } else if (rota.t === 'comprar') {
    titulo = 'Comprar';
    corpo = categorias((p) => linhaProduto(p, <>{brl(p.custo)}<br />tem {item(p.id)?.stock ?? 0}</>, () => { setQtd(10); ir({ t: 'produto', id: p.id }); }));
  } else if (rota.t === 'produto') {
    const p = produto(rota.id);
    titulo = p.nome;
    corpo = (
      <>
        <Cartao>
          <div className="flex justify-center"><Icone loja={loja} id={p.id} t={128} /></div>
          <Linha rotulo="Custo (un.)" valor={brl(p.custo)} />
          <Linha rotulo="No estoque" valor={item(p.id)?.stock ?? 0} />
          <Linha rotulo="Total" valor={brl(p.custo * qtd)} />
        </Cartao>
        {passos(CAPACIDADE - noEstoque(itens))}
        <Botao onClick={() => setPedido({ operacao: `Comprar ${qtd}x ${p.nome}`, valor: p.custo * qtd, volta: 1, fazer: () => comprar(user.uid, empresa.id, p, qtd, itens) })}>Comprar</Botao>
      </>
    );
  } else if (rota.t === 'areas') {
    titulo = 'Áreas de venda';
    corpo = AREAS.map((a) => (
      <Cartao key={a.id} onClick={() => ir({ t: 'area', area: a.id })}>
        <Linha rotulo={a.nome} valor={`${naArea(itens, a.id)}/${a.cap}`} />
        <Barra usado={naArea(itens, a.id)} total={a.cap} />
        <span className="text-sm text-gray-500">Atenção dos clientes: {'●'.repeat(a.peso)}{'○'.repeat(4 - a.peso)}</span>
      </Cartao>
    ));
  } else if (rota.t === 'area' || rota.t === 'escolher') {
    const area = AREAS.find((a) => a.id === rota.area)!;
    const escolher = rota.t === 'escolher';
    titulo = escolher ? 'Escolher produto' : area.nome;
    const abrir = (i: Item) => {
      const v = i.areas[area.id];
      setQtd(v?.qtd ?? Math.min(10, i.stock));
      setMargem(v?.margem ?? MARGEM_SUGERIDA[loja][0]);
      ir({ t: 'expor', area: area.id, id: i.productId });
    };
    const visiveis = itens.filter((i) => (escolher ? i.stock > 0 && !i.areas[area.id] : i.areas[area.id]));
    corpo = (
      <>
        <Barra usado={naArea(itens, area.id)} total={area.cap} />
        {!escolher && <Botao onClick={() => ir({ t: 'escolher', area: area.id })}>+ Adicionar produto</Botao>}
        {visiveis.map((i) => {
          const v = i.areas[area.id];
          return linhaProduto(produto(i.productId), v ? <>{v.qtd}/{v.alvo} un.<br />{brl(precoVenda(i.cost, v.margem))}</> : `${i.stock} no estoque`, () => abrir(i));
        })}
        {!visiveis.length && <p>{escolher ? 'Nada no estoque para expor aqui.' : 'Área vazia.'}</p>}
      </>
    );
  } else if (rota.t === 'expor') {
    const p = produto(rota.id);
    const i = item(rota.id)!;
    const area = rota.area;
    const nova = !i.areas[area];
    const [min, max] = MARGEM_SUGERIDA[loja];
    titulo = p.nome;
    corpo = (
      <>
        <Cartao>
          <div className="flex justify-center"><Icone loja={loja} id={p.id} t={96} /></div>
          <Linha rotulo="Custo" valor={brl(i.cost)} />
          <Linha rotulo="Venda" valor={brl(precoVenda(i.cost, margem))} />
          <Linha rotulo="Lucro (un.)" valor={brl(precoVenda(i.cost, margem) - i.cost)} />
          <Linha rotulo="No estoque" valor={i.stock} />
        </Cartao>
        <label className="block font-bold">Margem {margem}% <span className="font-normal text-gray-500">(sugerida {min}–{max}%)</span>
          <input type="range" min={0} max={80} value={margem} onChange={(e) => setMargem(Number(e.target.value))} className="w-full accent-[#9C27B0]" />
        </label>
        <p className="font-bold">Quantidade na área (0 retira)</p>
        {passos(i.stock + (i.areas[area]?.qtd ?? 0))}
        <Botao onClick={() => setPedido({ operacao: `Arrumar ${p.nome}`, valor: 0, volta: nova ? 2 : 1, fazer: () => expor(user.uid, i, area, qtd, margem, itens) })}>Confirmar</Botao>
      </>
    );
  } else if (rota.t === 'equipe') {
    titulo = 'Equipe';
    corpo = (
      <>
        {equipe.length < MAX_EQUIPE && <Botao onClick={() => ir({ t: 'contratar' })}>+ Contratar</Botao>}
        {equipe.map((e) => (
          <Cartao key={e.id}>
            <p className="text-xl font-bold">{FUNCOES[e.funcao as Funcao].nome}</p>
            <p className="text-gray-500">{FUNCOES[e.funcao as Funcao].faz}</p>
            <Linha rotulo="Custo mensal" valor={brl(custoMensal(e.funcao))} />
            {e.funcao === 'comprador' && (
              <div className="my-3 space-y-2">
                <label className="block">Estratégia
                  <select className={campo} value={e.estrategia} onChange={(ev) => ajustarComprador(e.id, ev.target.value as Estrategia, e.caixaMinimo)}>
                    <option value="vendidos">Mais vendidos</option>
                    <option value="lucro">Maior lucro</option>
                    <option value="qualidade">Mais estrelas</option>
                  </select>
                </label>
                <label className="block">Caixa mínimo (R$)
                  <input className={campo} inputMode="numeric" value={e.caixaMinimo} onChange={(ev) => ajustarComprador(e.id, e.estrategia, Number(ev.target.value.replace(/\D/g, '')))} />
                </label>
                <p className="text-sm text-gray-500">Compra de 10 em 10 o que está nas áreas e tem menos de 5 no estoque.</p>
              </div>
            )}
            <button className="mt-2 text-red-700 underline" onClick={() => setPedido({ operacao: 'Demitir', valor: 0, fazer: () => demitir(e.id) })}>Demitir</button>
          </Cartao>
        ))}
      </>
    );
  } else if (rota.t === 'contratar') {
    titulo = 'Contratar';
    corpo = (Object.keys(FUNCOES) as Funcao[]).filter((f) => !equipe.some((e) => e.funcao === f)).map((f) => (
      <Cartao key={f} onClick={() => setPedido({ operacao: `Contratar ${FUNCOES[f].nome}`, valor: 0, volta: 1, fazer: () => contratar(user.uid, empresa.id, f) })}>
        <p className="text-xl font-bold">{FUNCOES[f].nome}</p>
        <p className="text-gray-500">{FUNCOES[f].faz}</p>
        <Linha rotulo="Salário" valor={brl(FUNCOES[f].salario)} />
        <Linha rotulo="Custo mensal com encargos" valor={brl(custoMensal(f))} />
        <Linha rotulo="Por rodada" valor={brl(custoMensal(f) / 30)} />
      </Cartao>
    ));
  } else if (rota.t === 'caixa') {
    titulo = 'Caixa';
    const n = Number(valor);
    const mover = (sinal: number, nome: string) => setPedido({
      operacao: `${nome} ${brl(n)}`, valor: sinal > 0 ? n : 0,
      fazer: async () => { await transferir(user.uid, empresa.id, sinal * n); setValor(''); },
    });
    corpo = (
      <>
        <Cartao><Linha rotulo="Caixa da loja" valor={brl(empresa.companyCash ?? 0)} /></Cartao>
        <input className={campo} inputMode="numeric" placeholder="Valor" value={valor} onChange={(e) => setValor(e.target.value.replace(/\D/g, ''))} />
        <Botao onClick={() => mover(1, 'Depositar')}>Depositar do cofre pessoal</Botao>
        <Botao leve onClick={() => mover(-1, 'Retirar')}>Retirar para o cofre pessoal</Botao>
      </>
    );
  } else {
    titulo = 'Atividade';
    const meus = logs.filter((l) => l.companyId === empresa.id).sort((a, b) => b.timestamp - a.timestamp).slice(0, 30);
    corpo = meus.length
      ? meus.map((l) => <Cartao key={l.id}><p className="text-sm text-gray-500">{new Date(l.timestamp).toLocaleString('pt-BR')}</p><p>{l.message}</p></Cartao>)
      : <p>Nada aconteceu ainda.</p>;
  }

  return (
    <Tela titulo={titulo} voltar={voltar}>
      {aviso && <p role="status" className="rounded-xl border border-gray-200 bg-purple-100 p-3">{aviso}</p>}
      {corpo}
      <footer className="fixed inset-x-0 bottom-0 grid grid-cols-3 bg-[#9C27B0] py-3 text-center text-white">
        <p><span className="block text-sm opacity-70">Rodada</span>{getCurrentRound()}</p>
        <p><span className="block text-sm opacity-70">Turnos</span>{turnos}/50</p>
        <p><span className="block text-sm opacity-70">Caixa</span>{brl(empresa.companyCash ?? 0)}</p>
      </footer>
      {pedido && (
        <div className="fixed inset-0 z-20 flex items-end bg-black/50" onClick={() => setPedido(null)}>
          <div className="w-full space-y-3 rounded-t-2xl bg-gray-100 p-5" onClick={(e) => e.stopPropagation()}>
            <p className="text-2xl font-bold">{pedido.operacao}?</p>
            <Linha rotulo="Turnos a gastar" valor={pedido.operacao === 'Demitir' ? 0 : 1} />
            <Linha rotulo="Valor" valor={brl(pedido.valor)} />
            <Botao onClick={confirmar}>Confirmar</Botao>
            <Botao leve onClick={() => setPedido(null)}>Cancelar</Botao>
          </div>
        </div>
      )}
    </Tela>
  );
}
