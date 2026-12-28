// Regras da loja: compra -> estoque -> áreas de venda -> venda automática, com equipe.
import { db, collection, doc, getDoc, getDocs, query, where, writeBatch, increment, setDoc, deleteDoc } from '@/lib/localdb';
import { CATALOGO, MARGEM_SUGERIDA, type Loja, type Produto } from '@/lib/produtos';

export const CAPACIDADE = 150;
export const MAX_EQUIPE = 3;
const INTERVALO_VISITA = 2 * 60 * 1000;
const MAX_VISITAS = 720; // até 24h com o app fechado
const DIA = 24 * 60 * 60 * 1000;

// peso = quanto a área chama atenção dos visitantes
export const AREAS = [
  { id: 'vitrine', nome: 'Vitrine', cap: 30, peso: 4 },
  { id: 'frente', nome: 'Frente da loja', cap: 30, peso: 3 },
  { id: 'centro', nome: 'Centro da loja', cap: 45, peso: 2 },
  { id: 'fundos', nome: 'Fundos', cap: 45, peso: 1 },
] as const;
export type AreaId = (typeof AREAS)[number]['id'];

export interface Vaga { qtd: number; alvo: number; margem: number }
export interface Item {
  id: string; companyId: string; ownerId: string; productId: string; cost: number;
  stock: number; areas: Partial<Record<AreaId, Vaga>>;
}
export type Funcao = 'comprador' | 'repositor' | 'vendedor';
export type Estrategia = 'vendidos' | 'lucro' | 'qualidade';

export const FUNCOES: Record<Funcao, { nome: string; faz: string; salario: number }> = {
  comprador: { nome: 'Comprador', faz: 'Repõe o estoque sozinho, respeitando o caixa mínimo.', salario: 3000 },
  repositor: { nome: 'Repositor', faz: 'Leva produtos do estoque para as áreas de venda.', salario: 2400 },
  vendedor: { nome: 'Vendedor', faz: 'Aumenta em 35% a chance de o visitante comprar.', salario: 3000 },
};
/** Salário mensal + 20% de encargos; a cobrança é 1/30 por rodada. */
export const custoMensal = (f: Funcao) => FUNCOES[f].salario * 1.2;

const centavos = (v: number) => Math.round(v * 100) / 100;
export const precoVenda = (custo: number, margem: number) => centavos((custo * (100 + margem)) / 100);
export const naLoja = (i: Item) => Object.values(i.areas ?? {}).reduce((a, v) => a + (v?.qtd ?? 0), 0);
export const naArea = (itens: Item[], area: AreaId) => itens.reduce((a, i) => a + (i.areas?.[area]?.qtd ?? 0), 0);
export const noEstoque = (itens: Item[]) => itens.reduce((a, i) => a + i.stock, 0);

/** Converte o mostruário único da v1.1 para a área "centro". */
export function normalizar(d: any, id: string): Item {
  const { shelf, margin, ...resto } = d;
  const areas = d.areas ?? (shelf > 0 ? { centro: { qtd: shelf, alvo: shelf, margem: margin ?? 0 } } : {});
  return { ...resto, id, areas };
}

export function chanceDeCompra(loja: Loja, margem: number, estrelas: number) {
  const [min, max] = MARGEM_SUGERIDA[loja];
  const preco = Math.max(0, 1 - Math.max(0, margem - min) / (2 * max - min));
  return 0.6 * preco * (0.5 + estrelas / 10);
}

const ler = async (col: string, id: string): Promise<any> => (await getDoc(doc(db, col, id))).data();
const lista = async (col: string, campo: string, valor: string) =>
  (await getDocs(query(collection(db, col), where(campo, '==', valor)))).docs;

async function gastarTurno(userId: string) {
  const u = await ler('users', userId);
  if ((u?.turns ?? 0) < 1) throw new Error('Sem turnos. Um novo turno chega a cada 5 minutos.');
  return { turns: increment(-1), ...(u.turns >= 50 ? { lastTurnUpdate: Date.now() } : {}) };
}

const salvarItem = (item: Item) => {
  const { id, ...dados } = item;
  return setDoc(doc(db, 'inventory', id), dados);
};

export async function comprar(userId: string, companyId: string, produto: Produto, qtd: number, itens: Item[]) {
  const company = await ler('companies', companyId);
  const total = centavos(produto.custo * qtd);
  const livre = CAPACIDADE - noEstoque(itens);
  if (!Number.isInteger(qtd) || qtd < 1) throw new Error('Quantidade inválida.');
  if (qtd > livre) throw new Error(`Só cabem mais ${livre} no estoque.`);
  if (total > (company.companyCash ?? 0)) throw new Error('Caixa da empresa insuficiente.');
  const turno = await gastarTurno(userId);
  const atual = itens.find((i) => i.productId === produto.id);
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', userId), turno);
  batch.update(doc(db, 'companies', companyId), { companyCash: increment(-total) });
  const { id: _id, ...anterior } = atual ?? ({} as Item);
  batch.set(doc(db, 'inventory', `${companyId}_${produto.id}`), {
    ...anterior,
    companyId, ownerId: userId, productId: produto.id, cost: produto.custo,
    stock: (atual?.stock ?? 0) + qtd, areas: atual?.areas ?? {},
  });
  await batch.commit();
}

export async function expor(userId: string, item: Item, area: AreaId, qtd: number, margem: number, itens: Item[]) {
  const antes = item.areas[area]?.qtd ?? 0;
  const { cap, nome } = AREAS.find((a) => a.id === area)!;
  const outros = naArea(itens, area) - antes;
  if (!Number.isInteger(qtd) || qtd < 0 || qtd > item.stock + antes) throw new Error(`Escolha de 0 a ${item.stock + antes}.`);
  if (outros + qtd > cap) throw new Error(`Só cabem ${cap - outros} em ${nome}.`);
  if (noEstoque(itens) + antes - qtd > CAPACIDADE) throw new Error('Não há espaço no estoque para devolver.');
  const turno = await gastarTurno(userId);
  const areas = { ...item.areas };
  if (qtd) areas[area] = { qtd, alvo: qtd, margem };
  else delete areas[area];
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', userId), turno);
  batch.update(doc(db, 'inventory', item.id), { areas, stock: item.stock + antes - qtd });
  await batch.commit();
}

export async function contratar(userId: string, companyId: string, funcao: Funcao) {
  const equipe = await lista('employees', 'companyId', companyId);
  if (equipe.length >= MAX_EQUIPE) throw new Error('A equipe está completa.');
  if (equipe.some((e) => e.data().funcao === funcao)) throw new Error('Essa função já está ocupada.');
  const turno = await gastarTurno(userId);
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', userId), turno);
  batch.set(doc(db, 'employees', `${companyId}_${funcao}`), {
    companyId, ownerId: userId, funcao,
    ...(funcao === 'comprador' ? { estrategia: 'vendidos', caixaMinimo: 1000 } : {}),
  });
  await batch.commit();
}
export const demitir = (id: string) => deleteDoc(doc(db, 'employees', id));
export const ajustarComprador = async (id: string, estrategia: Estrategia, caixaMinimo: number) => {
  const atual = await ler('employees', id);
  await setDoc(doc(db, 'employees', id), { ...atual, estrategia, caixaMinimo });
};

export async function transferir(userId: string, companyId: string, valor: number) {
  const u = await ler('users', userId);
  const c = await ler('companies', companyId);
  if (!valor || (valor > 0 ? valor > u.personalCash : -valor > c.companyCash)) throw new Error('Saldo insuficiente.');
  const turno = await gastarTurno(userId);
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', userId), { ...turno, personalCash: increment(-valor) });
  batch.update(doc(db, 'companies', companyId), { companyCash: increment(valor) });
  await batch.commit();
}

function repor(itens: Item[]) {
  for (const { id, cap } of AREAS)
    for (const i of itens) {
      const vaga = i.areas[id];
      if (!vaga) continue;
      const n = Math.max(0, Math.min(vaga.alvo - vaga.qtd, i.stock, cap - naArea(itens, id)));
      vaga.qtd += n;
      i.stock -= n;
    }
}

/** Compra em lotes de 10 os produtos já expostos que estão acabando. Devolve o valor gasto. */
function abastecer(loja: Loja, itens: Item[], caixa: number, estrategia: Estrategia) {
  const nota = (i: Item) => {
    const p = CATALOGO[loja].find((x) => x.id === i.productId)!;
    if (estrategia === 'qualidade') return p.estrelas;
    if (estrategia === 'lucro') return p.custo * Math.max(...Object.values(i.areas).map((v) => v!.margem));
    return (i as any).vendidos ?? 0;
  };
  let gasto = 0;
  const fila = itens.filter((i) => Object.keys(i.areas).length && i.stock < 5).sort((a, b) => nota(b) - nota(a));
  for (const i of fila) {
    const n = Math.min(10, CAPACIDADE - noEstoque(itens), Math.floor((caixa - gasto) / i.cost));
    if (n <= 0) continue;
    i.stock += n;
    gasto += n * i.cost;
  }
  return centavos(gasto);
}

/** Processa tudo que aconteceu desde a última vez: salários, equipe e visitantes. */
export async function processarVendas(userId: string) {
  for (const c of await lista('companies', 'ownerId', userId)) {
    const company = c.data();
    const loja = company.offerId as Loja;
    const agora = Date.now();
    const ultima = company.lastSaleAt ?? agora;
    const visitas = Math.floor((agora - ultima) / INTERVALO_VISITA);
    if (company.lastSaleAt && visitas < 1) continue;

    const itens = (await lista('inventory', 'companyId', c.id)).map((d) => normalizar(d.data(), d.id));
    const equipe = (await lista('employees', 'companyId', c.id)).map((d) => d.data());
    let caixa = company.companyCash ?? 0;

    // Salários por rodada (dia). Sem caixa, vira dívida e a equipe para até quitar.
    const pagoEm = company.paidAt ?? agora;
    const dias = Math.floor((agora - pagoEm) / DIA);
    let divida = (company.divida ?? 0) + dias * equipe.reduce((a, e) => a + custoMensal(e.funcao) / 30, 0);
    const pago = Math.min(divida, caixa);
    caixa -= pago;
    divida = centavos(divida - pago);
    const ativos = new Map(divida > 0 ? [] : equipe.map((e) => [e.funcao as Funcao, e]));
    const bonus = ativos.has('vendedor') ? 1.35 : 1;
    const comprador = ativos.get('comprador');

    let receita = 0, vendidos = 0, compras = 0;
    for (let v = 0; v < Math.min(visitas, MAX_VISITAS); v++) {
      if (comprador) {
        const gasto = abastecer(loja, itens, caixa - (comprador.caixaMinimo ?? 0), comprador.estrategia);
        caixa -= gasto;
        compras += gasto;
      }
      if (ativos.has('repositor')) repor(itens);

      const vagas = itens.flatMap((i) => AREAS.filter((a) => (i.areas[a.id]?.qtd ?? 0) > 0).map((a) => ({ i, a })));
      let sorte = Math.random() * vagas.reduce((s, x) => s + x.a.peso, 0);
      const alvo = vagas.find((x) => (sorte -= x.a.peso) < 0);
      if (!alvo) continue;
      const vaga = alvo.i.areas[alvo.a.id]!;
      const produto = CATALOGO[loja]?.find((p) => p.id === alvo.i.productId);
      if (!produto || Math.random() >= chanceDeCompra(loja, vaga.margem, produto.estrelas) * bonus) continue;
      vaga.qtd -= 1;
      (alvo.i as any).vendidos = ((alvo.i as any).vendidos ?? 0) + 1;
      vendidos += 1;
      receita += precoVenda(alvo.i.cost, vaga.margem);
    }

    for (const i of itens) await salvarItem(i);
    const batch = writeBatch(db);
    batch.update(c.ref, {
      lastSaleAt: company.lastSaleAt ? ultima + visitas * INTERVALO_VISITA : agora,
      paidAt: pagoEm + dias * DIA,
      divida,
      companyCash: centavos(caixa + receita),
    });
    if (vendidos || compras || pago) {
      batch.set(doc(collection(db, 'activity_logs')), {
        companyId: c.id, ownerId: userId, type: 'system', value: centavos(receita), timestamp: agora,
        message: `Vendas: ${vendidos} item(ns), R$ ${receita.toFixed(2)}. Compras: R$ ${compras.toFixed(2)}. Salários: R$ ${pago.toFixed(2)}.`,
      });
    }
    await batch.commit();
  }
}
