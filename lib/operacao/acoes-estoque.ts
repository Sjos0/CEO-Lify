// Ações de compra, mostruário e margem.
import { type Produto } from '@/lib/produtos';
import type { AreaId, Fornecedor, Item } from '@/lib/dominio/tipos';
import { AREAS } from '@/lib/dominio/constantes';
import { centavos, naArea, noEstoque, comMargem, capEstoque, capArea, livreNoEstoque, custoCompra, misturarCompra } from '@/lib/dominio/regras';
import { lerLoja, salvarLoja } from '@/lib/infra/repositorio';
import { operar } from '@/lib/operacao/operar';

export async function comprar(userId: string, companyId: string, produto: Produto, qtd: number, itens: Item[], fornecedor: Fornecedor = 'padrao') {
  if (!Number.isInteger(qtd) || qtd < 1) throw new Error('Quantidade inválida.');
  const batch = await operar(userId, companyId, (c) => {
    const livre = livreNoEstoque(c, itens);
    if (qtd > livre) throw new Error(`Só cabem mais ${livre} no estoque.`);
    return centavos(custoCompra(produto, fornecedor) * qtd);
  });
  const atual = itens.find((i) => i.productId === produto.id);
  const { id: _id, ...anterior } = atual ?? ({} as Item);
  batch.salvarItem(`${companyId}_${produto.id}`, {
    ...anterior, companyId, ownerId: userId, productId: produto.id, ...misturarCompra(atual, produto, qtd, fornecedor),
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

/** Fornecedor já marcado na tela de compra. Não gasta turno. */
export async function definirFornecedor(companyId: string, fornecedorPadrao: Fornecedor) {
  await salvarLoja(companyId, { ...(await lerLoja(companyId)), fornecedorPadrao });
}
