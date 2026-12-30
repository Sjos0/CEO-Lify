// Acesso aos dados da loja. Só aqui a camada de comércio conversa com o banco local.
import { db, collection, doc, getDoc, getDocs, query, where, writeBatch, increment, setDoc } from '@/lib/localdb';

const ler = async (col: string, id: string): Promise<any> => (await getDoc(doc(db, col, id))).data();
const lista = async (col: string, campo: string, valor: string): Promise<{ id: string; dados: any }[]> =>
  (await getDocs(query(collection(db, col), where(campo, '==', valor)))).docs.map((d) => ({ id: d.id, dados: d.data() }));

export const lerUsuario = (id: string) => ler('users', id);
export const lerLoja = (id: string) => ler('companies', id);
export const lerFuncionario = (id: string) => ler('employees', id);

export const listarLojas = (ownerId: string) => lista('companies', 'ownerId', ownerId);
export const listarItens = (companyId: string) => lista('inventory', 'companyId', companyId);
export const listarFuncionarios = (companyId: string) => lista('employees', 'companyId', companyId);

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
