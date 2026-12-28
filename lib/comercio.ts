// Regras do ciclo de comércio: comprar -> estoque -> mostruário -> venda automática.
import { db, collection, doc, getDoc, getDocs, query, where, writeBatch, increment } from '@/lib/localdb';
import { CATALOGO, MARGEM_SUGERIDA, type Loja, type Produto } from '@/lib/produtos';

export const CAPACIDADE = 150;
const INTERVALO_VISITA = 2 * 60 * 1000; // um visitante a cada 2 minutos
const MAX_VISITAS = 720; // no máximo 24h de vendas acumuladas com o app fechado

export interface Item {
  id: string; companyId: string; ownerId: string; productId: string;
  stock: number; shelf: number; cost: number; margin: number;
}

export const precoVenda = (custo: number, margem: number) => Math.round(custo * (100 + margem)) / 100;

/** Chance de um visitante comprar: cai conforme a margem passa da sugerida. */
export function chanceDeCompra(loja: Loja, margem: number, estrelas: number) {
  const [min, max] = MARGEM_SUGERIDA[loja];
  const preco = Math.max(0, 1 - Math.max(0, margem - min) / (2 * max - min));
  return 0.6 * preco * (0.5 + estrelas / 10);
}

async function gastarTurno(userId: string) {
  const u: any = (await getDoc(doc(db, 'users', userId))).data();
  if ((u?.turns ?? 0) < 1) throw new Error('Sem turnos. Um novo turno chega a cada 5 minutos.');
  // Com os turnos cheios, o relógio de recarga começa a contar agora.
  return { turns: increment(-1), ...(u.turns >= 50 ? { lastTurnUpdate: Date.now() } : {}) };
}

export async function comprar(userId: string, companyId: string, produto: Produto, qtd: number, itens: Item[]) {
  const company: any = (await getDoc(doc(db, 'companies', companyId))).data();
  const total = Math.round(produto.custo * qtd * 100) / 100;
  const noEstoque = itens.reduce((a, i) => a + i.stock, 0);
  if (!Number.isInteger(qtd) || qtd < 1) throw new Error('Quantidade inválida.');
  if (noEstoque + qtd > CAPACIDADE) throw new Error(`Só cabem mais ${CAPACIDADE - noEstoque} no estoque.`);
  if (total > (company.companyCash ?? 0)) throw new Error('Caixa da empresa insuficiente.');
  const turno = await gastarTurno(userId);
  const atual = itens.find((i) => i.productId === produto.id);
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', userId), turno);
  batch.update(doc(db, 'companies', companyId), { companyCash: increment(-total) });
  batch.set(doc(db, 'inventory', `${companyId}_${produto.id}`), {
    companyId, ownerId: userId, productId: produto.id, cost: produto.custo,
    stock: (atual?.stock ?? 0) + qtd, shelf: atual?.shelf ?? 0, margin: atual?.margin ?? 0,
  });
  await batch.commit();
}

/** Define quantas unidades ficam no mostruário (0 devolve tudo ao estoque) e a margem. */
export async function expor(userId: string, item: Item, qtd: number, margem: number, itens: Item[]) {
  const total = item.stock + item.shelf;
  const outros = itens.reduce((a, i) => a + (i.id === item.id ? 0 : i.shelf), 0);
  const estoqueDepois = itens.reduce((a, i) => a + (i.id === item.id ? 0 : i.stock), 0) + total - qtd;
  if (!Number.isInteger(qtd) || qtd < 0 || qtd > total) throw new Error(`Escolha de 0 a ${total}.`);
  if (outros + qtd > CAPACIDADE) throw new Error(`Só cabem ${CAPACIDADE - outros} no mostruário.`);
  if (estoqueDepois > CAPACIDADE) throw new Error('Não há espaço no estoque para devolver.');
  const turno = await gastarTurno(userId);
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', userId), turno);
  batch.update(doc(db, 'inventory', item.id), { shelf: qtd, stock: total - qtd, margin: margem });
  await batch.commit();
}

/** Gera as vendas de todo o tempo decorrido desde a última visita processada. */
export async function processarVendas(userId: string) {
  const companies = await getDocs(query(collection(db, 'companies'), where('ownerId', '==', userId)));
  for (const c of companies.docs) {
    const company = c.data();
    const loja = company.offerId as Loja;
    const agora = Date.now();
    const ultima = company.lastSaleAt ?? agora;
    const visitas = Math.floor((agora - ultima) / INTERVALO_VISITA);
    if (company.lastSaleAt && visitas < 1) continue;

    const snap = await getDocs(query(collection(db, 'inventory'), where('companyId', '==', c.id)));
    const itens = snap.docs.map((d) => ({ ...d.data(), id: d.id }) as Item);
    let receita = 0;
    let vendidos = 0;
    for (let v = 0; v < Math.min(visitas, MAX_VISITAS); v++) {
      const expostos = itens.filter((i) => i.shelf > 0);
      if (!expostos.length) break;
      const item = expostos[Math.floor(Math.random() * expostos.length)];
      const produto = CATALOGO[loja]?.find((p) => p.id === item.productId);
      if (!produto || Math.random() >= chanceDeCompra(loja, item.margin, produto.estrelas)) continue;
      item.shelf -= 1;
      vendidos += 1;
      receita += precoVenda(item.cost, item.margin);
    }
    const batch = writeBatch(db);
    batch.update(c.ref, {
      lastSaleAt: company.lastSaleAt ? ultima + visitas * INTERVALO_VISITA : agora,
      companyCash: increment(Math.round(receita * 100) / 100),
    });
    if (vendidos) {
      itens.forEach((i) => batch.update(doc(db, 'inventory', i.id), { shelf: i.shelf }));
      batch.set(doc(collection(db, 'activity_logs')), {
        companyId: c.id, ownerId: userId, type: 'system', value: receita, timestamp: agora,
        message: `Vendas: ${vendidos} item(ns), R$ ${receita.toFixed(2)}.`,
      });
    }
    await batch.commit();
  }
}

export async function transferir(userId: string, companyId: string, valor: number) {
  const u: any = (await getDoc(doc(db, 'users', userId))).data();
  const c: any = (await getDoc(doc(db, 'companies', companyId))).data();
  if (!valor || (valor > 0 ? valor > u.personalCash : -valor > c.companyCash)) throw new Error('Saldo insuficiente.');
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', userId), { personalCash: increment(-valor) });
  batch.update(doc(db, 'companies', companyId), { companyCash: increment(valor) });
  await batch.commit();
}
