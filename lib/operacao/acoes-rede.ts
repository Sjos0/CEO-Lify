// Ações sobre a Rede de Negócios. Criar, renomear e dissolver não gastam turno.
import { db, doc, deleteDoc, setDoc } from '@/lib/localdb';
import { lerLoja, listarLojas, listarFuncionarios, salvarLoja, lerRede } from '@/lib/infra/repositorio';
import { validarRede, idsDaRede, ehGerente } from '@/lib/dominio/rede';
import type { Rede } from '@/lib/dominio/tipos';
import { demitir } from '@/lib/operacao/acoes-equipe';

const limpar = (nome: string) => {
  const n = nome.trim().slice(0, 30);
  if (!n) throw new Error('Digite o nome da rede.');
  return n;
};

export async function criarRede(userId: string, nome: string, matrizId: string, filiaisIds: string[]) {
  const lojas = new Map((await listarLojas(userId)).map((d) => [d.id, d.dados]));
  validarRede(lojas, matrizId, filiaisIds);
  const id = `rede_${matrizId}`;
  const rede: Rede = { ownerId: userId, nome: limpar(nome), ramo: lojas.get(matrizId)!.offerId, matrizId, filiaisIds };
  await setDoc(doc(db, 'redes', id), rede);
  for (const l of idsDaRede(rede)) await salvarLoja(l, { ...lojas.get(l)!, redeId: id });
  return id;
}

export async function renomearRede(id: string, nome: string) {
  await setDoc(doc(db, 'redes', id), { ...(await lerRede(id)), nome: limpar(nome) });
}

/** Demite os gerentes (contas já vencidas continuam) e devolve as lojas ao estado individual. */
export async function dissolverRede(id: string) {
  const rede = await lerRede(id);
  if (!rede) return;
  for (const g of await listarFuncionarios(rede.matrizId)) if (ehGerente(g.dados.funcao)) await demitir(g.id);
  for (const l of idsDaRede(rede)) {
    const c = await lerLoja(l);
    if (!c) continue;
    const resto = { ...c };
    delete resto.redeId;
    await salvarLoja(l, resto);
  }
  await deleteDoc(doc(db, 'redes', id));
}

/** Loja que vai fechar: sem matriz ou sem filial a rede deixa de existir. */
export async function sairDaRede(companyId: string) {
  const c = await lerLoja(companyId);
  if (!c?.redeId) return;
  const rede = await lerRede(c.redeId);
  if (!rede) return;
  const filiaisIds = rede.filiaisIds.filter((x) => x !== companyId);
  if (rede.matrizId === companyId || !filiaisIds.length) return dissolverRede(c.redeId);
  await setDoc(doc(db, 'redes', c.redeId), { ...rede, filiaisIds });
}
