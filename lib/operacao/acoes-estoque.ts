// Ações de compra, mostruário e margem.
import { type Produto } from '@/lib/produtos';
import type { AreaId, Item } from '@/lib/dominio/tipos';
import { AREAS } from '@/lib/dominio/constantes';
import { centavos, naArea, noEstoque, comMargem, capEstoque, capArea, livreNoEstoque, custoCompra, misturarCompra, nivelQualidade, maxNiveis, custoMelhoria, devolucao, reais, lotesDe, comLotes } from '@/lib/dominio/regras';
import { anotar } from '@/lib/operacao/contas';
import type { Aprendizado } from '@/lib/aprendizado';
import { deleteField } from '@/lib/localdb';
import { operar } from '@/lib/operacao/operar';

export async function comprar(userId: string, companyId: string, produto: Produto, qtd: number, itens: Item[]) {
  if (!Number.isInteger(qtd) || qtd < 1) throw new Error('Quantidade inválida.');
  const atual = itens.find((i) => i.productId === produto.id);
  let nivel = 0;
  const batch = await operar(userId, companyId, (c) => {
    // Recompra feita pelo jogador libera o produto que o Comprador evitava por causa de devolução.
    const pontos = (c.aprendizado as Aprendizado | undefined)?.comprador?.produtos;
    if (pontos && pontos[produto.id] < 0) delete pontos[produto.id];
    nivel = nivelQualidade(c, produto, atual);
    const livre = livreNoEstoque(c, itens);
    if (qtd > livre) throw new Error(`Só cabem mais ${livre} no estoque.`);
    return centavos(custoCompra(produto, nivel) * qtd);
  });
  const { id: _id, ...anterior } = atual ?? ({} as Item);
  batch.salvarItem(`${companyId}_${produto.id}`, {
    ...anterior, companyId, ownerId: userId, productId: produto.id, ...misturarCompra(atual, produto, qtd, nivel),
    stock: (atual?.stock ?? 0) + qtd, areas: atual?.areas ?? {},
  });
  await batch.confirmar();
}

export async function expor(userId: string, item: Item, area: AreaId, qtd: number, margem: number, itens: Item[]) {
  const antes = item.areas[area]?.qtd ?? 0;
  const nome = AREAS.find((a) => a.id === area)!.nome;
  if (!Number.isInteger(qtd) || qtd < 0 || qtd > item.stock + antes) throw new Error(`Escolha de 0 a ${item.stock + antes}.`);
  const batch = await operar(userId, item.companyId, (c) => {
    const livre = capArea(c, area) - (naArea(itens, area) - antes);
    if (qtd > livre) throw new Error(`Só cabem ${livre} em ${nome}.`);
    if (noEstoque(itens) + antes - qtd > capEstoque(c)) throw new Error('Não há espaço no estoque para devolver.');
    return 0;
  });
  const areas = { ...item.areas };
  if (qtd) areas[area] = { qtd, alvo: qtd, margem };
  else delete areas[area];
  batch.atualizarItem(item.id, { margem, areas: comMargem(areas, margem), stock: item.stock + antes - qtd });
  await batch.confirmar();
}

/** Ajusta a margem de um produto sem mexer no mostruário. */
export async function ajustarMargem(userId: string, item: Item, margem: number) {
  const batch = await operar(userId, item.companyId, () => 0);
  batch.atualizarItem(item.id, { margem, areas: comMargem(item.areas, margem) });
  await batch.confirmar();
}

/** Desbloqueia o próximo nível de qualidade do produto. Permanente; não mexe no estoque atual. */
export async function melhorarQualidade(userId: string, companyId: string, produto: Produto, itens: Item[]) {
  const batch = await operar(userId, companyId, (c) => {
    const atual = nivelQualidade(c, produto, itens.find((i) => i.productId === produto.id));
    if (atual >= maxNiveis(produto)) throw new Error('A qualidade já está no máximo.');
    c.melhorias = { ...c.melhorias, [produto.id]: atual + 1 };
    return custoMelhoria(produto, atual + 1);
  });
  await batch.confirmar();
}

/** Devolve unidades do estoque ao fornecedor, com desconto. Mostruário, custo médio e qualidade não mudam. */
export async function devolver(userId: string, companyId: string, produto: Produto, qtd: number, itens: Item[]) {
  if (!Number.isInteger(qtd) || qtd < 1) throw new Error('Quantidade inválida.');
  const item = itens.find((i) => i.productId === produto.id);
  if (!item || qtd > item.stock) throw new Error(`Só há ${item?.stock ?? 0} no estoque.`);
  const { volta, tiradas } = devolucao(item, qtd);
  const sobra = lotesDe(item, produto.estrelas);
  for (const t of tiradas) sobra.find((l) => l.q === (item.lotes ? t.q : sobra[0].q))!.n -= t.n;
  const novo = comLotes(sobra.filter((l) => l.n > 0), item, produto.estrelas);
  const batch = await operar(userId, companyId, (c, rodada) => {
    c.companyCash = centavos((c.companyCash ?? 0) + volta);
    anotar(c, rodada, 'receita', volta);
    // Sinal negativo de demanda: o Comprador para de repor o que o jogador devolveu.
    const a = (c.aprendizado ?? {}) as Aprendizado;
    const produtos = { ...a.comprador?.produtos };
    produtos[produto.id] = Math.min(produtos[produto.id] ?? 0, 0) - 1;
    c.aprendizado = { ...a, comprador: { produtos } };
    c.feed = [{ t: Date.now(), produto: produto.id, msg: `↩️ Devolveu ${qtd}x ${produto.nome} ao fornecedor por ${reais(volta)}` }, ...(c.feed ?? [])].slice(0, 150);
    return 0;
  });
  batch.atualizarItem(item.id, { ...novo, lotes: novo.lotes ?? deleteField(), stock: item.stock - qtd, ...(item.comprado ? { comprado: Math.max(0, item.comprado - qtd) } : {}) });
  await batch.confirmar();
}
