// Acesso aos dados da loja. Só aqui a camada de comércio conversa com o banco local.
import type { Empresa, Funcionario, ItemSalvo, Rede, Usuario } from '@/lib/dominio/tipos';
import { db, collection, doc, getDoc, getDocs, query, where, writeBatch, increment, setDoc } from '@/lib/localdb';

// Borda com o banco: o documento entra sem tipo e sai daqui já como tipo do domínio.
const ler = async <T>(col: string, id: string) => (await getDoc(doc(db, col, id))).data() as T;
const lista = async <T>(col: string, campo: string, valor: string): Promise<{ id: string; dados: T }[]> =>
  (await getDocs(query(collection(db, col), where(campo, '==', valor)))).docs.map((d) => ({ id: d.id, dados: d.data() as T }));

export const lerUsuario = (id: string) => ler<Usuario>('users', id);
export const lerLoja = (id: string) => ler<Empresa>('companies', id);
export const lerFuncionario = (id: string) => ler<Funcionario>('employees', id);

export const lerRede = (id: string) => ler<Rede>('redes', id);

export const listarLojas = (ownerId: string) => lista<Empresa>('companies', 'ownerId', ownerId);
export const listarItens = (companyId: string) => lista<ItemSalvo>('inventory', 'companyId', companyId);
export const listarFuncionarios = (companyId: string) => lista<Funcionario>('employees', 'companyId', companyId);

export const salvarLoja = (id: string, dados: object) => setDoc(doc(db, 'companies', id), dados);

/** Várias gravações aplicadas de uma vez, só no `confirmar`. */
export function novaTransacao() {
  const batch = writeBatch(db);
  return {
    salvarLoja: (id: string, dados: object) => batch.set(doc(db, 'companies', id), dados),
    salvarItem: (id: string, dados: object) => batch.set(doc(db, 'inventory', id), dados),
    atualizarItem: (id: string, campos: object) => batch.update(doc(db, 'inventory', id), campos),
    salvarFuncionario: (id: string, dados: object) => batch.set(doc(db, 'employees', id), dados),
    apagarLoja: (id: string) => batch.delete(doc(db, 'companies', id)),
    apagarItem: (id: string) => batch.delete(doc(db, 'inventory', id)),
    apagarFuncionario: (id: string) => batch.delete(doc(db, 'employees', id)),
    /** Desconta 1 turno; `reiniciarRelogio` começa a contar a recarga a partir de agora. */
    gastarTurno: (userId: string, reiniciarRelogio: boolean) =>
      batch.update(doc(db, 'users', userId), { turns: increment(-1), ...(reiniciarRelogio ? { lastTurnUpdate: Date.now() } : {}) }),
    somarCaixaPessoal: (userId: string, valor: number) => batch.update(doc(db, 'users', userId), { personalCash: increment(valor) }),
    confirmar: () => batch.commit(),
  };
}
