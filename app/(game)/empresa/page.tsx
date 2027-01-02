'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { db, collection, doc, query, where, onSnapshot } from '@/lib/localdb';
import { CATALOGO, CATEGORIAS, MARGEM_SUGERIDA, type Loja, type Produto } from '@/lib/produtos';
import FotoFuncionario from '@/components/loja/FotoFuncionario';
import { AREAS, ATRIBUTOS, CAMPANHAS, CANDIDATOS, ESSENCIAIS, FUNCOES, NIVEIS } from '@/lib/dominio/constantes';
import { ajustes, margemDe, maxEquipe, expostos, ativos, atrasadas, capArea, capEstoque, livreNoEstoque, limitarQtd, maxNaArea, custoAmpliar, custoRenomear, naArea, naLoja, nivelDe, salarioDe, noEstoque, normalizar, patrimonioDe, precoVenda } from '@/lib/dominio/regras';
import { ampliar, fecharLoja, renomear, fecharResumo } from '@/lib/operacao/acoes-loja';
import { cuidarPublicidade, cancelarServico, contratarServico } from '@/lib/operacao/acoes-servicos';
import { ajustarMargem, comprar, devolver, expor } from '@/lib/operacao/acoes-estoque';
import { melhorarQualidade } from '@/lib/operacao/acoes-estoque';
import { custoCompra, nivelQualidade, qualidadeNivel, maxNiveis, custoMelhoria, qualidadeDe, devolucao, separarLotes, lotesDe, rotuloQualidade } from '@/lib/dominio/regras';
import { pagarConta, pagarTudo, transferir } from '@/lib/operacao/acoes-contas';
import { contratar, demitir } from '@/lib/operacao/acoes-equipe';
import { CriarRede, GerenciarRede, Gerentes, Gaveta, Selos, IconeRede, type RedeDoc } from '@/components/rede/Rede';
import { daLoja, ehGerente, idsDaRede, nomeNaRede } from '@/lib/dominio/rede';
import { criarRede, renomearRede, dissolverRede } from '@/lib/operacao/acoes-rede';
import type { AreaId, Conta, Funcao, Hora, Item } from '@/lib/dominio/tipos';
import Avaliacoes from '@/components/loja/Avaliacoes';
import Pagamento from '@/components/loja/Pagamento';
import Equipe from '@/components/loja/Equipe';
import { ComprarMercadorias, ReporMercadorias } from '@/components/loja/Estrategias';
import { Estoque, Painel, Valores, exposto } from '@/components/loja/Resumo';
import Quantidade from '@/components/loja/Quantidade';
import Contas from '@/components/loja/Contas';
import Declaracao from '@/components/loja/Declaracao';
import Abertura from '@/components/Abertura';
import Dinheiro from '@/components/loja/Dinheiro';
import GraficoFluxo from '@/components/loja/Fluxo';
import Loja3D from '@/components/loja/Loja3D';
import { getCurrentRound } from '@/lib/gameLoop';
import { Barra, Botao, Cartao, Icone, Linha, Tela, brl } from '@/components/loja/ui';

type Rota =
  | { t: 'lista' | 'loja' | 'estoque' | 'comprar' | 'areas' | 'equipe' | 'contratar' | 'caixa' | 'atividade' | 'servicos' | 'ofertasServ' | 'estrutura' | 'contas' | 'pagamento' | 'avaliacoes' | 'fcomprar' | 'frepor' | 'config' | 'falencia' }
  | { t: 'redes' | 'criarRede' }
  | { t: 'rede' | 'gerentes'; redeId: string }
  | { t: 'candidatos'; funcao: Funcao } | { t: 'contrato'; id: string } | { t: 'detalhe'; e: { msg: string; detalhes?: string[] } }
  | { t: 'produto' | 'devolver'; id: string } | { t: 'area' | 'escolher'; area: AreaId }
  | { t: 'expor'; area?: AreaId; id: string };
interface Pedido { operacao: string; valor: number; rotulo?: string; turnos?: number; fazer: () => Promise<void>; volta?: number }

const campo = 'w-full rounded-xl border border-gray-200 bg-white p-3 text-lg';

export default function EmpresaPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [empresas, setEmpresas] = useState<any[]>();
  const [todos, setTodos] = useState<Item[]>([]);
  const [equipeToda, setEquipe] = useState<any[]>([]);
  const [aba, setAba] = useState<'feed' | 'relatorios'>('feed');
  const [prazo, setPrazo] = useState(1);
  const [novoNome, setNovoNome] = useState('');
  const [abaEquipe, setAbaEquipe] = useState<'pessoas' | 'funcoes'>('pessoas');
  const [turnos, setTurnos] = useState(0);
  const [pessoal, setPessoal] = useState(0);
  const aberto = useRef(0); // só anima o que chegar depois de abrir a atividade
  const [redes, setRedes] = useState<RedeDoc[]>([]);
  const [atual, setAtual] = useState('');
  const [pilha, setPilha] = useState<Rota[]>([{ t: 'lista' }]);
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
      ouvir('redes', setRedes),
      onSnapshot(doc(db, 'users', user.uid), (s) => { setTurnos(s.data()?.turns ?? 0); setPessoal(s.data()?.personalCash ?? 0); }),
    ];
    return () => fim.forEach((f) => f());
  }, [user]);

  // Atalho vindo de um e-mail: /empresa?loja=ID&tela=contas
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const tela = q.get('tela');
    if (tela !== 'contas' && tela !== 'estoque') return;
    setAtual(q.get('loja') ?? '');
    setPilha([{ t: tela }]);
  }, []);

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

  if (!user || !empresas) return <Abertura />;
  const empresa = empresas.find((e) => e.id === atual) ?? empresas[0];
  const rodada = getCurrentRound();
  const criarLoja = (
    <button aria-label="Criar loja" onClick={() => router.push('/empresa/ofertas')} className="ml-auto h-10 w-10 shrink-0 rounded-full bg-white text-3xl leading-none text-[#9C27B0]">+</button>
  );
  if (!empresa)
    return (
      <Tela titulo="Negócios" voltar={() => router.push('/dashboard')} direita={criarLoja} centralizar={false}>
        <p>Você ainda não tem uma loja. Toque no + para fundar a primeira.</p>
      </Tela>
    );

  const loja = empresa.offerId as Loja;
  const itens = todos.filter((i) => i.companyId === empresa.id);
  const todaEquipe = equipeToda.filter((e) => e.companyId === empresa.id);
  const equipe = daLoja(todaEquipe);
  const redeDe = (id: string) => redes.find((r) => idsDaRede(r).includes(id));
  const minhaRede = redeDe(empresa.id);
  const lojasDa = (r: RedeDoc) => idsDaRede(r).map((id) => empresas.find((e) => e.id === id)).filter(Boolean);
  const exibido = (e: any) => { const r = redeDe(e.id); return r ? nomeNaRede(r, e.id) : e.name; };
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

  const estrelas = (v: number) => Math.round(v * 10) / 10;
  // Qualidades presentes no produto (estoque e mostruário), ex.: "3/4".
  const qualidades = (p: Produto) => {
    const i = item(p.id);
    const l = i ? lotesDe(i, p.estrelas) : [];
    return l.length ? rotuloQualidade(l) : estrelas(qualidadeDe(i, p));
  };
  const linhaProduto = (p: Produto, detalhe: React.ReactNode, onClick: () => void) => (
    <Cartao key={p.id} onClick={onClick}>
      <span className="flex items-center gap-3">
        <Icone loja={loja} id={p.id} />
        <span className="flex-1">
          <span className="block text-lg font-bold">{p.nome}</span>
          <span className="text-[#FFB400]">★ {qualidades(p)}</span>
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
  const margemAtual = (i?: Item) => (i && (margemDe(i.areas) ?? i.margem)) ?? MARGEM_SUGERIDA[loja][0];
  const abrirAjuste = (id: string) => { setMargem(margemAtual(item(id))); ir({ t: 'expor', id }); };
  const contas: Conta[] = [...(empresa.contas ?? [])].sort((a, b) => a.vence - b.vence);
  const atraso = atrasadas(empresa, rodada);
  const contratos = ativos(empresa, rodada);
  const feed = empresa.feed ?? [];
  const hora = (t: number) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const ha = (t: number) => { const m = Math.max(0, Math.floor((Date.now() - t) / 60000)); return m < 60 ? `há ${m} min` : `há ${Math.floor(m / 60)} h`; };
  const secao = (nome: string, t: 'equipe' | 'servicos' | 'estrutura' | 'caixa', filhos: React.ReactNode) => (
    <Cartao onClick={() => ir({ t })}>
      <span className="mb-2 flex justify-between text-xl font-bold">{nome}<span>›</span></span>
      {filhos}
    </Cartao>
  );
  const custoServicos = (tipo: string) => contratos.map((k) => CAMPANHAS.find((c) => c.id === k.id)!).filter((c) => c.tipo === tipo);
  const linhaServico = (nome: string, lista: { parcela: number }[]) => (
    <Linha rotulo={`${nome}: ${lista.length} contrato(s)`} valor={<span className="text-red-600">-{brl(lista.reduce((a, c) => a + c.parcela, 0))}/rodada</span>} />
  );
  const estruturas = [
    { nome: 'Mostruário', nivel: empresa.nivelMostruario ?? 1, info: `${150 * (empresa.nivelMostruario ?? 1)} produtos, ${25 * (empresa.nivelMostruario ?? 1)} m²`, campo: 'nivelMostruario' as const },
    { nome: 'Estoque', nivel: empresa.nivelEstoque ?? 1, info: `${capEstoque(empresa)} produtos, ${25 * (empresa.nivelEstoque ?? 1)} m²`, campo: 'nivelEstoque' as const },
    { nome: 'Funcionários', nivel: empresa.nivelEquipe ?? 1, info: `${maxEquipe(empresa)} pessoas, ${25 * (empresa.nivelEquipe ?? 1)} m²`, campo: 'nivelEquipe' as const },
  ];

  const abrirLoja = (id: string) => { setAtual(id); ir({ t: 'loja' }); };
  const gerenciar = (r: RedeDoc) => { setAtual(r.matrizId); ir({ t: 'rede', redeId: r.id }); };
  const tentar = async (acao: () => Promise<unknown>) => {
    try { await acao(); setAviso('✓ Feito!'); }
    catch (e) { setAviso(e instanceof Error ? e.message : 'Falha na operação.'); }
  };
  const redeAberta = rota.t === 'rede' || rota.t === 'gerentes' ? redes.find((r) => r.id === rota.redeId) : undefined;

  let titulo = exibido(empresa);
  let corpo: React.ReactNode = null;

  const cartaoLoja = (e: any) => {
    const r = redeDe(e.id);
    return (
      <div key={e.id}>
          <Cartao onClick={() => abrirLoja(e.id)}>
          <span className="block text-xl font-bold">{exibido(e)}</span>
          <span className="mb-3 block text-gray-500">Comércio / {e.businessCategory}</span>
          <span className="grid grid-cols-3 text-center text-sm text-gray-500">
            <span><b className="block text-lg text-gray-900">{daLoja(equipeToda.filter((f) => f.companyId === e.id)).length}</b>Funcionários</span>
            <span><b className="block text-lg text-gray-900">{e.storageCapacity || 100} m²</b>Área construída</span>
            <span><b className="block text-lg text-gray-900">Zn Única</b>Região</span>
          </span>
        </Cartao>
        {r && <Selos rede={r} atual={e.id} abrirLoja={abrirLoja} gerenciar={() => gerenciar(r)} />}
      </div>
    );
  };

  if (rota.t === 'lista') {
    titulo = 'Negócios';
    corpo = (
      <>
        {redes.map((r) => (
          <section key={r.id} className="space-y-3 rounded-2xl border-2 border-[#9C27B0]/30 p-2">
            <h2 className="flex items-center gap-2 font-bold text-[#9C27B0]"><IconeRede t={18} />{r.nome}</h2>
            {lojasDa(r).map(cartaoLoja)}
          </section>
        ))}
        {empresas.filter((e) => !redeDe(e.id)).map(cartaoLoja)}
      </>
    );
  } else if (rota.t === 'loja') {
    const tudo = exposto(loja, itens);
    const devendo = contas.filter((x) => x.vence <= rodada + 1).reduce((a, x) => a + x.valor, 0);
    corpo = (
      <>
        <Cartao onClick={() => ir({ t: 'avaliacoes' })}>
          <span className="flex justify-between text-xl font-bold">Avaliações dos clientes<span>›</span></span>
          <span className="text-gray-500">Placar do ciclo: {empresa.lote?.n ?? 0}/100</span>
        </Cartao>
        {atraso.length > 0 && <p className="rounded-xl bg-red-100 p-3 text-red-800">Há contas vencidas. A equipe parou até você pagar em Financeiro.</p>}
        {empresa.resumo && (
          <div className="entra rounded-xl bg-white p-3 shadow-sm">
            <p className="whitespace-pre-line">{empresa.resumo.msg}</p>
            <button onClick={() => fecharResumo(empresa.id)} className="mt-2 font-bold text-[#9C27B0]">Entendi</button>
          </div>
        )}
        <Botao onClick={() => { aberto.current = Date.now(); ir({ t: 'atividade' }); }}>Ver atividade em tempo real</Botao>
        {minhaRede && <Gaveta key={empresa.id} rede={minhaRede} atual={empresa.id} lojas={lojasDa(minhaRede)} rodada={rodada} gerenciar={() => gerenciar(minhaRede)} />}
        <Painel titulo="Mostruário" caixa={`${tudo.qtd}/${AREAS.reduce((a, x) => a + capArea(empresa, x.id), 0)}`} legenda="Produtos" estrelas={tudo.estrelas} onClick={() => ir({ t: 'areas' })}>
          <Valores custo={tudo.custo} venda={tudo.venda} />
        </Painel>
        <Estoque loja={loja} itens={itens} total={capEstoque(empresa)} onClick={() => ir({ t: 'estoque' })} />
        <Painel titulo="Funcionários" caixa={`${equipe.length}/${maxEquipe(empresa)}`} legenda="Pessoas" onClick={() => ir({ t: 'equipe' })}>
          {ATRIBUTOS.map((a, j) => {
            const media = equipe.reduce((t, e) => t + 'DCBA'.indexOf(nivelDe(e).atributos[j]), 0) / (equipe.length || 1);
            return <Linha key={a} rotulo={a} valor={equipe.length ? 'DCBA'[Math.round(media)] : '-'} />;
          })}
          <Linha rotulo="Mensal:" valor={<span className="whitespace-nowrap text-red-600">-{brl(equipe.reduce((t, e) => t + salarioDe(empresa, e), 0))}</span>} />
        </Painel>
        {secao('Serviços', 'servicos', <>
          <Linha rotulo="Essenciais: 2 contratos" valor={<span className="text-red-600">-R$ 300/rodada</span>} />
          {linhaServico('Publicidade', custoServicos('Publicidade'))}
          {linhaServico('Tecnologia', custoServicos('Tecnologia'))}
        </>)}
        {secao('Estrutura', 'estrutura', estruturas.map((e) => <Linha key={e.nome} rotulo={`${e.nome} (nível ${e.nivel})`} valor={e.info} />))}
        {secao('Financeiro', 'caixa', <>
          <Linha rotulo="Caixa" valor={<Dinheiro valor={empresa.companyCash ?? 0} />} />
          <Linha rotulo="A pagar" valor={<span className="text-red-600">-{brl(devendo)}</span>} />
          <Linha rotulo="Patrimônio" valor={brl(patrimonioDe(empresa))} />
          <GraficoFluxo lojas={[empresa]} rodada={rodada} />
        </>)}
        {empresa.offerId === 'bijuterias' && (empresa.imovelId ?? 'padrao') === 'padrao' && (
          <Loja3D key={empresa.id} feed={empresa.feed ?? []} funcoes={equipe.map((e) => e.funcao)} />
        )}
      </>
    );
  } else if (rota.t === 'redes') {
    titulo = 'Redes';
    corpo = (
      <>
        {redes.map((r) => <Cartao key={r.id} onClick={() => gerenciar(r)}><span className="text-xl font-bold">{r.nome} ›</span></Cartao>)}
        <Botao onClick={() => ir({ t: 'criarRede' })}>+ Criar Rede de Negócios</Botao>
      </>
    );
  } else if (rota.t === 'criarRede') {
    titulo = 'Criar Rede de Negócios';
    corpo = <CriarRede lojas={empresas} criar={(nome, matriz, filiais) => tentar(async () => { await criarRede(user.uid, nome, matriz, filiais); history.go(-(pilha.length - 1)); })} />;
  } else if (rota.t === 'rede' || rota.t === 'gerentes') {
    const r = redeAberta;
    titulo = rota.t === 'rede' ? 'Gerenciar Rede' : 'Gerentes';
    const gerentes = todaEquipe.filter((e) => ehGerente(e.funcao));
    if (!r) corpo = <p>Esta rede não existe mais.</p>;
    else if (rota.t === 'rede')
      corpo = <GerenciarRede key={r.id} rede={r} ramo={empresa.businessCategory} lojas={lojasDa(r)} equipe={gerentes} rodada={rodada}
        gerentes={() => ir({ t: 'gerentes', redeId: r.id })} renomear={(n) => tentar(() => renomearRede(r.id, n))}
        dissolver={() => tentar(async () => { await dissolverRede(r.id); history.go(-(pilha.length - 1)); })} />;
    else
      corpo = <Gerentes matriz={empresa} equipe={gerentes} contratar={(funcao) => ir({ t: 'candidatos', funcao })}
        demitir={(id) => setPedido({ operacao: 'Demitir', valor: 0, turnos: 0, fazer: () => demitir(id) })} />;
  } else if (rota.t === 'estoque') {
    titulo = 'Estoque';
    const linhas = categorias((p) => {
      const i = item(p.id);
      return i?.stock ? linhaProduto(p, <>{i.stock} un.<br />margem {margemAtual(i)}%</>, () => abrirAjuste(p.id)) : null;
    });
    corpo = (
      <>
        <Barra usado={noEstoque(itens)} total={capEstoque(empresa)} />
        <Botao onClick={() => ir({ t: 'comprar' })}>+ Comprar produtos</Botao>
        {noEstoque(itens) ? linhas : <p>Estoque vazio.</p>}
      </>
    );
  } else if (rota.t === 'comprar') {
    titulo = 'Comprar';
    corpo = categorias((p) => linhaProduto(p, <>{brl(p.custo)}<br />tem {item(p.id)?.stock ?? 0}</>, () => { setQtd(10); ir({ t: 'produto', id: p.id }); }));
  } else if (rota.t === 'produto') {
    const p = produto(rota.id);
    const nivel = nivelQualidade(empresa, p, item(p.id));
    const unitario = custoCompra(p, nivel);
    const proximo = nivel < maxNiveis(p) ? nivel + 1 : 0;
    const investimento = proximo ? custoMelhoria(p, proximo) : 0;
    const falta = investimento - (empresa.companyCash ?? 0);
    const livre = livreNoEstoque(empresa, itens);
    const n = limitarQtd(qtd, livre);
    titulo = p.nome;
    corpo = (
      <>
        <Cartao>
          <div className="flex justify-center"><Icone loja={loja} id={p.id} t={128} /></div>
          <Linha rotulo="Custo (un.)" valor={brl(unitario)} />
          <Linha rotulo="Qualidade da compra" valor={`★ ${estrelas(qualidadeNivel(p, nivel))}`} />
          <Linha rotulo="No estoque" valor={item(p.id)?.stock ?? 0} />
          {item(p.id) && separarLotes(item(p.id)!, p.estrelas).estoque.map((l) => <Linha key={l.q} rotulo={`· ★${estrelas(l.q)} no estoque`} valor={`${l.n} un. a ${brl(l.c)}`} />)}
          {item(p.id) && separarLotes(item(p.id)!, p.estrelas).loja.map((l) => <Linha key={l.q} rotulo={`· ★${estrelas(l.q)} no mostruário`} valor={`${l.n} un.`} />)}
          <Linha rotulo="Total" valor={brl(unitario * n)} />
        </Cartao>
        {!livre && <p role="alert" className="rounded-xl bg-red-100 p-3 text-red-800">Estoque cheio: {noEstoque(itens)}/{capEstoque(empresa)}. Venda, exponha no mostruário ou amplie o estoque em Estrutura.</p>}
        <Quantidade valor={n} max={livre} mudar={setQtd} />
        <Botao desativado={!n} onClick={() => setPedido({ operacao: `Comprar ${n}x ${p.nome}`, valor: unitario * n, volta: 1, fazer: () => comprar(user.uid, empresa.id, p, n, itens) })}>Comprar</Botao>
        {!!item(p.id)?.stock && <Botao leve onClick={() => abrirAjuste(p.id)}>Ajustar margem</Botao>}
        {!!item(p.id)?.stock && <Botao leve onClick={() => { setQtd(1); ir({ t: 'devolver', id: p.id }); }}>Devolver ao fornecedor</Botao>}
        {proximo ? (
          <Cartao>
            <p className="font-bold">Melhorar qualidade ★ {estrelas(qualidadeNivel(p, nivel))} → ★ {estrelas(qualidadeNivel(p, proximo))}</p>
            <Linha rotulo="Investimento (permanente)" valor={brl(investimento)} />
            <Linha rotulo="Novo custo (un.)" valor={brl(custoCompra(p, proximo))} />
            <p className="text-sm">As próximas compras vêm melhores: o cliente gosta mais e aceita pagar mais. O estoque atual não muda.</p>
            {falta > 0 && <p role="alert" className="text-red-800">Faltam {brl(falta)} no caixa da empresa.</p>}
            <Botao desativado={falta > 0} onClick={() => setPedido({ operacao: `Melhorar qualidade: ${p.nome}`, valor: investimento, volta: 0, fazer: () => melhorarQualidade(user.uid, empresa.id, p, itens) })}>Melhorar qualidade</Botao>
          </Cartao>
        ) : <p className="text-center font-bold">Qualidade no máximo.</p>}
      </>
    );
  } else if (rota.t === 'devolver') {
    const p = produto(rota.id);
    const i = item(rota.id);
    const tem = i?.stock ?? 0;
    const n = limitarQtd(qtd, tem);
    const { volta, prejuizo } = devolucao(i ?? { cost: 0, stock: 0, areas: {} }, n);
    titulo = 'Devolver ao fornecedor';
    corpo = (
      <>
        <Cartao>
          <div className="flex justify-center"><Icone loja={loja} id={p.id} t={96} /></div>
          <p className="text-center text-xl font-bold">{p.nome}</p>
          <Linha rotulo="No estoque" valor={tem} />
          <Linha rotulo="Quantidade a devolver" valor={n} />
          <Linha rotulo="Volta ao caixa" valor={<span className="text-green-600">{brl(volta)}</span>} />
          <Linha rotulo="Prejuízo sobre o custo" valor={<span className="text-red-600">-{brl(prejuizo)}</span>} />
        </Cartao>
        <p className="text-gray-500">O fornecedor paga 60% do custo. O que está no mostruário precisa voltar ao estoque antes. Não dá para desfazer.</p>
        <Quantidade valor={n} max={tem} mudar={setQtd} />
        <Botao desativado={!n} onClick={() => setPedido({ operacao: `Devolver ${n}x ${p.nome} (prejuízo de ${brl(prejuizo)})`, valor: volta, rotulo: 'Volta ao caixa', volta: 1, fazer: () => devolver(user.uid, empresa.id, p, n, itens) })}>Devolver</Botao>
      </>
    );
  } else if (rota.t === 'areas') {
    titulo = 'Mostruário';
    corpo = AREAS.map((a) => {
      const t = exposto(loja, itens, a.id);
      return (
        <Painel key={a.id} titulo={a.nome} caixa={`${t.qtd}/${capArea(empresa, a.id)}`} legenda="Produtos" estrelas={t.estrelas} onClick={() => ir({ t: 'area', area: a.id })}>
          <Valores custo={t.custo} venda={t.venda} />
        </Painel>
      );
    });
  } else if (rota.t === 'area' || rota.t === 'escolher') {
    const area = AREAS.find((a) => a.id === rota.area)!;
    const escolher = rota.t === 'escolher';
    titulo = escolher ? 'Escolher produto' : area.nome;
    const abrir = (i: Item) => {
      const v = i.areas[area.id];
      setQtd(v?.qtd || Math.min(10, i.stock));
      setMargem(margemAtual(i));
      ir({ t: 'expor', area: area.id, id: i.productId });
    };
    const visiveis = escolher ? itens.filter((i) => i.stock > 0 && !i.areas[area.id]?.qtd) : expostos(itens, area.id, ajustes(empresa).repositor[area.id]?.ordem);
    corpo = (
      <>
        <Barra usado={naArea(itens, area.id)} total={capArea(empresa, area.id)} />
        {!escolher && <Botao onClick={() => ir({ t: 'escolher', area: area.id })}>+ Adicionar produto</Botao>}
        {visiveis.map((i) => {
          const v = i.areas[area.id];
          return linhaProduto(produto(i.productId), v?.qtd ? <>{v.qtd}/{v.alvo} un.<br />{brl(precoVenda(i.cost, v.margem))}</> : `${i.stock} no estoque`, () => abrir(i));
        })}
        {!visiveis.length && <p>{escolher ? 'Nada no estoque para expor aqui.' : 'Área vazia.'}</p>}
      </>
    );
  } else if (rota.t === 'expor') {
    const p = produto(rota.id);
    const i = item(rota.id)!;
    const area = rota.area;
    const nova = !!area && !i.areas[area]?.qtd;
    const [min, max] = MARGEM_SUGERIDA[loja];
    const maximo = area ? maxNaArea(empresa, itens, i, area) : 0;
    const n = limitarQtd(qtd, maximo);
    titulo = p.nome;
    corpo = (
      <>
        <Cartao>
          <div className="flex justify-center"><Icone loja={loja} id={p.id} t={96} /></div>
          <Linha rotulo="Custo" valor={brl(i.cost)} />
          <Linha rotulo="Venda" valor={brl(precoVenda(i.cost, margem))} />
          <Linha rotulo="Lucro (un.)" valor={brl(precoVenda(i.cost, margem) - i.cost)} />
          <Linha rotulo="No estoque" valor={i.stock} />
          {lotesDe(i, p.estrelas).map((l) => <Linha key={l.q} rotulo={`· ★${estrelas(l.q)} (estoque e mostruário)`} valor={`${l.n} un.`} />)}
        </Cartao>
        <label className="block font-bold">Margem {margem}% <span className="font-normal text-gray-500">(sugerida {min}–{max}%)</span>
          <span className="block text-sm font-normal text-gray-500">Vale para este produto em todos os cômodos.</span>
          <input type="range" min={0} max={80} value={margem} onChange={(e) => setMargem(Number(e.target.value))} className="w-full accent-[#9C27B0]" />
        </label>
        {equipe.some((e) => e.funcao === 'repositor') && ajustes(empresa).repositor.margens?.[p.id] !== undefined && <p className="rounded-xl bg-purple-100 p-3">O Repositor mantém a margem fixa em {ajustes(empresa).repositor.margens![p.id]}%.</p>}
        {area ? (<>
          <p className="font-bold">Quantidade na área (0 retira)</p>
          {!maximo && <p role="alert" className="rounded-xl bg-red-100 p-3 text-red-800">Área cheia. Retire outro produto ou amplie o Mostruário em Estrutura.</p>}
          <Quantidade valor={n} max={maximo} mudar={setQtd} />
          <Botao onClick={() => setPedido({ operacao: `Arrumar ${p.nome}`, valor: 0, volta: nova ? 2 : 1, fazer: () => expor(user.uid, i, area, n, margem, itens) })}>Confirmar</Botao>
        </>) : (<>
          <Botao onClick={() => setPedido({ operacao: `Ajustar margem de ${p.nome}`, valor: 0, volta: 1, fazer: () => ajustarMargem(user.uid, i, margem) })}>Salvar margem</Botao>
          <Botao leve onClick={() => ir({ t: 'areas' })}>Ir ao mostruário</Botao>
          {!!item(p.id)?.stock && <Botao leve onClick={() => { setQtd(1); ir({ t: 'devolver', id: p.id }); }}>Devolver ao fornecedor</Botao>}
        </>)}
      </>
    );
  } else if (rota.t === 'equipe') {
    titulo = 'Funcionários';
    corpo = (
      <Equipe empresa={empresa} equipe={equipe} aba={abaEquipe} setAba={setAbaEquipe}
        contratar={() => (equipe.length < maxEquipe(empresa) ? ir({ t: 'contratar' }) : setAviso('Sem vaga. Amplie Funcionários em Estrutura.'))}
        demitir={(id) => setPedido({ operacao: 'Demitir', valor: 0, turnos: 0, fazer: () => demitir(id) })}
        abrir={(t) => ir({ t })} />
    );
  } else if (rota.t === 'fcomprar' || rota.t === 'frepor') {
    const salvo = () => { history.back(); window.addEventListener('popstate', () => setAviso('✓ Estratégia salva!'), { once: true }); };
    titulo = rota.t === 'fcomprar' ? 'Comprar mercadorias' : 'Repor mercadorias';
    corpo = rota.t === 'fcomprar'
      ? <ComprarMercadorias key={empresa.id} empresa={empresa} equipe={equipe} salvo={salvo} />
      : <ReporMercadorias key={empresa.id} empresa={empresa} itens={itens} salvo={salvo} organizar={(area) => ir({ t: 'area', area })} />;
  } else if (rota.t === 'contratar') {
    titulo = 'Contratar';
    corpo = (Object.keys(FUNCOES) as Funcao[]).filter((f) => !ehGerente(f) && !equipe.some((e) => e.funcao === f)).map((f) => (
      <Cartao key={f} onClick={() => ir({ t: 'candidatos', funcao: f })}>
        <p className="text-xl font-bold">{FUNCOES[f].nome}</p>
        <p className="text-gray-500">{FUNCOES[f].faz}</p>
      </Cartao>
    ));
  } else if (rota.t === 'candidatos') {
    const f = rota.funcao;
    titulo = FUNCOES[f].nome;
    corpo = NIVEIS.map((n, i) => (
      <Cartao key={n.nome} onClick={() => setPedido({ operacao: `Contratar ${CANDIDATOS[f][i]}`, valor: salarioDe({}, { funcao: f, nivel: i }), volta: 2, fazer: () => contratar(user.uid, empresa.id, f, i) })}>
        <FotoFuncionario nome={CANDIDATOS[f][i]} />
        <p className="text-xl font-bold">{CANDIDATOS[f][i]} <span className="text-[#FFB400]">★ {n.estrelas}</span></p>
        <p className="text-gray-500">{n.nome}</p>
        {ATRIBUTOS.map((a, j) => <Linha key={a} rotulo={a} valor={n.atributos[j]} />)}
        <Linha rotulo="Salário de entrada por rodada" valor={brl(salarioDe({}, { funcao: f, nivel: i }))} />
        <Linha rotulo="Após provar retorno" valor={brl(n.custo)} />
      </Cartao>
    ));
  } else if (rota.t === 'servicos') {
    titulo = 'Serviços';
    corpo = (
      <>
        <Botao onClick={() => ir({ t: 'ofertasServ' })}>+ Contratar serviço</Botao>
        {equipe.some((e) => e.funcao === 'marketing') && (
          <Botao leve onClick={() => {
            const k = ajustes(empresa).marketing.campanhas.filter((id) => !contratos.some((x) => x.id === id && x.inicio + x.prazo - 1 > rodada));
            setPedido({ operacao: 'Contratar/renovar publicidades', valor: k.reduce((a, id) => a + CAMPANHAS.find((x) => x.id === id)!.sinal, 0), fazer: () => cuidarPublicidade(user.uid, empresa.id) });
          }}>Pedir ao Assistente de Marketing</Botao>
        )}
        {ESSENCIAIS.map((e) => <Cartao key={e.id}><Linha rotulo={`${e.nome} (essencial)`} valor={`${brl(e.valor)}/rodada`} /></Cartao>)}
        {contratos.map((k) => {
          const c = CAMPANHAS.find((x) => x.id === k.id)!;
          return (
            <Cartao key={k.id}>
              <p className="text-xl font-bold">{c.nome}</p>
              <Linha rotulo="Custo" valor={`${brl(c.parcela)}/rodada`} />
              <Linha rotulo="Ativo até a rodada" valor={k.inicio + k.prazo - 1} />
              <button className="mt-2 text-red-700 underline" onClick={() => setPedido({ operacao: `Cancelar ${c.nome}`, valor: c.multa, fazer: () => cancelarServico(user.uid, empresa.id, k.id) })}>Cancelar (multa {brl(c.multa)})</button>
            </Cartao>
          );
        })}
      </>
    );
  } else if (rota.t === 'ofertasServ') {
    titulo = 'Selecionar oferta';
    corpo = CAMPANHAS.filter((c) => !contratos.some((k) => k.id === c.id)).map((c) => (
      <Cartao key={c.id} onClick={() => { setPrazo(1); ir({ t: 'contrato', id: c.id }); }}>
        <p className="text-xl font-bold">{c.nome}</p>
        <p className="text-gray-500">{c.tipo}</p>
        <Linha rotulo="Sinal" valor={brl(c.sinal)} />
        <Linha rotulo="Por rodada" valor={brl(c.parcela)} />
        <Linha rotulo="Prazo" valor="até 3 rodadas" />
      </Cartao>
    ));
  } else if (rota.t === 'contrato') {
    const c = CAMPANHAS.find((x) => x.id === rota.id)!;
    titulo = 'Confirmar contrato';
    corpo = (
      <>
        <Cartao>
          <p className="text-xl font-bold">{c.nome}</p>
          <p className="my-2">O contrato começa com o sinal de {brl(c.sinal)} e traz visitantes até o fim do prazo. Cada parcela de {brl(c.parcela)} vence nas rodadas seguintes.</p>
          <p>Cancelar antes custa {brl(c.multa)} de multa.</p>
        </Cartao>
        <label className="block font-bold">Prazo
          <select className={campo} value={prazo} onChange={(e) => setPrazo(Number(e.target.value))}>
            {[1, 2, 3].map((n) => <option key={n} value={n}>{n} rodada(s)</option>)}
          </select>
        </label>
        <Botao onClick={() => setPedido({ operacao: `Contratar ${c.nome}`, valor: c.sinal, volta: 2, fazer: () => contratarServico(user.uid, empresa.id, c.id, prazo) })}>Contratar</Botao>
      </>
    );
  } else if (rota.t === 'estrutura') {
    titulo = 'Estrutura';
    corpo = estruturas.map((e) => (
      <Cartao key={e.nome}>
        <p className="text-xl font-bold">{e.nome}, nível {e.nivel}</p>
        <p className="mb-2 text-gray-500">{e.info}</p>
        {e.nivel < 3 && (
          <Botao onClick={() => setPedido({ operacao: `Ampliar ${e.nome}`, valor: custoAmpliar(empresa, e.nivel), fazer: () => ampliar(user.uid, empresa.id, e.campo) })}>
            Ampliar por {brl(custoAmpliar(empresa, e.nivel))}
          </Botao>
        )}
      </Cartao>
    ));
  } else if (rota.t === 'caixa') {
    titulo = 'Financeiro';
    const n = Number(valor);
    const mover = (sinal: number, nome: string) => setPedido({
      operacao: `${nome} ${brl(n)}`, valor: sinal > 0 ? n : 0,
      fazer: async () => { await transferir(user.uid, empresa.id, sinal * n); setValor(''); },
    });
    corpo = (
      <>
        <Cartao>
          <Linha rotulo="Caixa da loja" valor={<Dinheiro valor={empresa.companyCash ?? 0} />} />
          <Linha rotulo="Sua conta pessoal" valor={brl(pessoal)} />
        </Cartao>
        <input className={campo} inputMode="numeric" placeholder="Valor" value={valor} onChange={(e) => setValor(e.target.value.replace(/\D/g, ''))} />
        <div className="flex gap-3">
          <Botao onClick={() => mover(1, 'Depositar')}>Depositar</Botao>
          <Botao leve onClick={() => mover(-1, 'Retirar')}>Retirar</Botao>
        </div>
        <Cartao onClick={() => ir({ t: 'contas' })}>
          <span className="mb-2 block text-xl font-bold">Contas a pagar ›</span>
          {atraso.length > 0 && <Linha rotulo={`Vencidas (${atraso.length})`} valor={<span className="text-red-600">-{brl(atraso.reduce((a, x) => a + x.valor, 0))}</span>} />}
          {[0, 1, 2, 3].map((d) => {
            const l = contas.filter((x) => x.vence === rodada + d);
            return l.length ? <Linha key={d} rotulo={`Rodada ${rodada + d} (${l.length})`} valor={<span className="text-red-600">-{brl(l.reduce((a, x) => a + x.valor, 0))}</span>} /> : null;
          })}
        </Cartao>
        <Cartao>
          <p className="mb-2 text-xl font-bold">Contas a receber</p>
          {empresa.receber?.length ? empresa.receber.map((x: any) => <Linha key={x.vence} rotulo={`Rodada ${x.vence}`} valor={brl(x.valor)} />) : <p className="text-gray-500">Nada a receber.</p>}
        </Cartao>
        <Cartao onClick={() => ir({ t: 'pagamento' })}><span className="text-xl font-bold">Pagamento ›</span></Cartao>
        <Cartao><GraficoFluxo lojas={[empresa]} rodada={rodada} /></Cartao>
      </>
    );
  } else if (rota.t === 'contas') {
    titulo = 'Contas a pagar';
    const pagar = async (id: string) => {
      try { await pagarConta(empresa.id, id); setAviso('✓ Pago!'); }
      catch (e) { setAviso(e instanceof Error ? e.message : 'Falha ao pagar.'); }
    };
    const total = contas.filter((x) => x.vence <= rodada + 1).reduce((a, x) => a + x.valor, 0);
    const temAssistente = equipe.some((e) => e.funcao === 'financeiro');
    corpo = (
      <Contas key={empresa.id} contas={contas} rodada={rodada} caixa={empresa.companyCash ?? 0} temAssistente={temAssistente} pagar={pagar}
        assistente={() => (temAssistente
          ? setPedido({ operacao: 'Pagar contas da rodada', valor: total, fazer: () => pagarTudo(user.uid, empresa.id) })
          : ir({ t: 'contratar' }))} />
    );
  } else if (rota.t === 'pagamento') {
    titulo = 'Pagamento';
    corpo = <Pagamento loja={empresa} operador={equipe.some((e) => e.funcao === 'caixa')} />;
  } else if (rota.t === 'config') {
    titulo = 'Configurações';
    const custo = custoRenomear(empresa);
    corpo = (
      <>
        <Cartao>
          <p className="mb-2 text-xl font-bold">Nome da loja</p>
          <input aria-label="Novo nome" className={campo} maxLength={30} placeholder={empresa.name} value={novoNome} onChange={(e) => setNovoNome(e.target.value)} />
          <div className="my-2"><Linha rotulo="Custo (conta pessoal)" valor={<span className="text-red-600">-{brl(custo)}</span>} /></div>
          <Botao onClick={() => setPedido({ operacao: `Mudar o nome para ${novoNome.trim()}`, valor: custo, turnos: 0, fazer: async () => { await renomear(user.uid, empresa.id, novoNome); setNovoNome(''); } })}>Mudar nome</Botao>
        </Cartao>
        <Cartao>
          <p className="text-xl font-bold">Encerrar o negócio</p>
          <p className="mb-3 text-gray-500">Venda ou peça falência. Veja a declaração antes de confirmar.</p>
          <Botao leve onClick={() => ir({ t: 'falencia' })}>Vender ou pedir falência</Botao>
        </Cartao>
      </>
    );
  } else if (rota.t === 'falencia') {
    titulo = 'Encerrar loja';
    corpo = (
      <Declaracao empresa={empresa} itens={itens} equipe={equipe} fechar={async () => {
        const id = empresa.id;
        history.go(-(pilha.length - 1));
        setPilha([{ t: 'lista' }]);
        setAtual('');
        await fecharLoja(user.uid, id);
      }} />
    );
  } else if (rota.t === 'avaliacoes') {
    titulo = 'Avaliações dos clientes';
    corpo = <Avaliacoes lista={empresa.avaliacoes ?? []} placar={empresa.lote?.n ?? 0} />;
  } else if (rota.t === 'detalhe') {
    const e = rota.e;
    titulo = 'Detalhes';
    corpo = <Cartao><p className="mb-3 text-lg font-bold">{e.msg}</p>{e.detalhes?.map((d, i) => <p key={i} className="border-t border-gray-100 py-2">{d}</p>)}</Cartao>;
  } else {
    titulo = 'Atividade em tempo real';
    const horas: Hora[] = [...(empresa.horas ?? [])].reverse();
    const agora = new Date();
    const passado = ((agora.getHours() * 60 + agora.getMinutes()) / 1440) * 100;
    corpo = (
      <>
        <div className="flex gap-3">
          <Botao leve={aba !== 'feed'} onClick={() => setAba('feed')}>Atividade</Botao>
          <Botao leve={aba !== 'relatorios'} onClick={() => setAba('relatorios')}>Relatórios</Botao>
        </div>
        <p className="font-bold">Rodada {rodada}</p>
        <Barra usado={passado} total={100} />
        {aba === 'feed' && (feed.length ? feed.map((e: any, n: number) => (
          <div key={`${e.t}-${e.msg}`} className={e.t > aberto.current ? 'entra' : ''} style={{ animationDelay: `${(e.d ?? 0) * 0.4}s` }}>
          <Cartao onClick={e.detalhes ? () => ir({ t: 'detalhe', e }) : undefined}>
            <span className="flex items-center gap-3">
              {e.produto && <Icone loja={loja} id={e.produto} />}
              <span className="flex-1">
                <span className="block">{e.msg}{e.detalhes ? ' ›' : ''}</span>
                <span className="text-sm text-gray-500">{hora(e.t)}, {ha(e.t)} {Date.now() - e.t < 25_000 && <b className="novo text-red-600">NOVO</b>}</span>
              </span>
            </span>
          </Cartao>
          </div>
        )) : <p>Nada aconteceu ainda. Exponha produtos nas áreas de venda.</p>)}
        {aba === 'relatorios' && (horas.length ? horas.map((h) => (
          <Cartao key={h.h}>
            <p className="mb-2 font-bold">{new Date(h.h).toLocaleDateString('pt-BR')}, {hora(h.h)}</p>
            <Linha rotulo="Unidades vendidas" valor={h.vendas} />
            <Linha rotulo="Receita" valor={brl(h.receita)} />
            <Linha rotulo="Lucro bruto" valor={brl(h.lucro)} />
            <Linha rotulo="Margem sobre o custo" valor={h.receita > h.lucro ? `${((h.lucro / (h.receita - h.lucro)) * 100).toFixed(1)}%` : '0%'} />
            <Linha rotulo="Visitantes" valor={h.visitantes} />
            <Linha rotulo="Conversão" valor={h.visitantes ? `${Math.round((h.compradores / h.visitantes) * 100)}%` : '0%'} />
          </Cartao>
        )) : <p>Os relatórios aparecem aqui a cada hora de vendas.</p>)}
      </>
    );
  }

  return (
    <Tela titulo={titulo} voltar={voltar} centralizar={rota.t === 'loja'} direita={rota.t === 'lista' ? (
      <span className="flex shrink-0 gap-2">
        <button aria-label="Rede de Negócios" onClick={() => ir({ t: redes.length ? 'redes' : 'criarRede' })} className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#9C27B0]"><IconeRede /></button>
        {criarLoja}
      </span>
    ) : rota.t === 'loja' && (
      // eslint-disable-next-line @next/next/no-img-element
      <button aria-label="Configurações da loja" className="shrink-0 rounded-lg bg-white p-1" onClick={() => ir({ t: 'config' })}><img src="/icones/config.png" alt="" width={36} height={36} style={{ imageRendering: 'pixelated' }} /></button>
    )}>
      {aviso && <p role="status" className="rounded-xl border border-gray-200 bg-purple-100 p-3">{aviso}</p>}
      {corpo}
      <footer className="fixed inset-x-0 bottom-0 grid grid-cols-3 bg-[#9C27B0] py-3 text-center text-white">
        <p><span className="block text-sm opacity-70">Rodada</span>{rodada}</p>
        <p><span className="block text-sm opacity-70">Turnos</span>{turnos}/50</p>
        <p><span className="block text-sm opacity-70">{redeAberta ? 'R$ Rede' : 'Caixa'}</span><span className="rounded-full bg-white px-2"><Dinheiro key={redeAberta?.id ?? empresa.id} valor={redeAberta ? lojasDa(redeAberta).reduce((a, l: any) => a + (l.companyCash ?? 0), 0) : empresa.companyCash ?? 0} /></span></p>
      </footer>
      {pedido && (
        <div className="fixed inset-0 z-20 flex items-end bg-black/50" onClick={() => setPedido(null)}>
          <div className="w-full space-y-3 rounded-t-2xl bg-gray-100 p-5" onClick={(e) => e.stopPropagation()}>
            <p className="text-2xl font-bold">{pedido.operacao}?</p>
            <Linha rotulo="Turnos a gastar" valor={pedido.turnos ?? 1} />
            <Linha rotulo={pedido.rotulo ?? 'Valor'} valor={brl(pedido.valor)} />
            <Botao onClick={confirmar}>Confirmar</Botao>
            <Botao leve onClick={() => setPedido(null)}>Cancelar</Botao>
          </div>
        </div>
      )}
    </Tela>
  );
}
