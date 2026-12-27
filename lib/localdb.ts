// Banco local (localStorage) com a mesma API que o jogo usava do Firestore.
type Data = Record<string, any>;
type Store = Record<string, Record<string, Data>>;
export const STORE_KEY = 'ceolify-db';
export const db = {};

const load = (): Store => {
  if (typeof window === 'undefined') return {};
  const raw = localStorage.getItem(STORE_KEY);
  return raw ? JSON.parse(raw) : {};
};
const listeners = new Set<() => void>();
const save = (s: Store) => {
  localStorage.setItem(STORE_KEY, JSON.stringify(s));
  queueMicrotask(() => listeners.forEach((l) => l()));
};

export type DocRef = { kind: 'doc'; col: string; id: string };
export type ColRef = { kind: 'col'; col: string; filters: Constraint[] };
type Constraint =
  | { t: 'where'; f: string; v: any }
  | { t: 'order'; f: string; dir: 'asc' | 'desc' }
  | { t: 'limit'; n: number };

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
export const collection = (_db: unknown, col: string): ColRef => ({ kind: 'col', col, filters: [] });
export function doc(a: any, col?: string, id?: string): DocRef {
  if (a?.kind === 'col') return { kind: 'doc', col: a.col, id: col ?? newId() };
  return { kind: 'doc', col: col!, id: id ?? newId() };
}
export const where = (f: string, op: '==', v: any): Constraint => ({ t: 'where', f, v });
export const orderBy = (f: string, dir: 'asc' | 'desc' = 'asc'): Constraint => ({ t: 'order', f, dir });
export const limit = (n: number): Constraint => ({ t: 'limit', n });
export const query = (c: ColRef, ...cs: Constraint[]): ColRef => ({ ...c, filters: [...c.filters, ...cs] });

type Op = { __op: 'inc'; n: number } | { __op: 'del' };
export const increment = (n: number): any => ({ __op: 'inc', n } as Op);
export const deleteField = (): any => ({ __op: 'del' } as Op);

function apply(target: Data, patch: Data) {
  for (const [key, value] of Object.entries(patch)) {
    const path = key.split('.');
    const last = path.pop()!;
    let obj = target;
    for (const p of path) obj = obj[p] ??= {};
    if (value?.__op === 'inc') obj[last] = (Number(obj[last]) || 0) + value.n;
    else if (value?.__op === 'del') delete obj[last];
    else if (value !== undefined) obj[last] = value;
  }
}

type Write = { type: 'set' | 'update' | 'delete'; ref: DocRef; data?: Data; merge?: boolean };
function commit(writes: Write[]) {
  const s = load();
  for (const w of writes) {
    const col = (s[w.ref.col] ??= {});
    if (w.type === 'delete') delete col[w.ref.id];
    else {
      if (w.type === 'update' && !col[w.ref.id]) throw new Error(`Documento inexistente: ${w.ref.col}/${w.ref.id}`);
      const base = w.type === 'set' && !w.merge ? {} : { ...col[w.ref.id] };
      apply(base, w.data!);
      col[w.ref.id] = base;
    }
  }
  save(s);
}

const docSnap = (ref: DocRef, data?: Data) => ({
  id: ref.id,
  ref,
  exists: () => data !== undefined,
  data: (): any => data,
});

function querySnap(c: ColRef) {
  let rows = Object.entries(load()[c.col] ?? {});
  for (const f of c.filters) if (f.t === 'where') rows = rows.filter(([, d]) => d[f.f] === f.v);
  for (const f of c.filters)
    if (f.t === 'order') rows.sort(([, a], [, b]) => (a[f.f] > b[f.f] ? 1 : a[f.f] < b[f.f] ? -1 : 0) * (f.dir === 'desc' ? -1 : 1));
  for (const f of c.filters) if (f.t === 'limit') rows = rows.slice(0, f.n);
  const docs = rows.map(([id, d]) => docSnap({ kind: 'doc', col: c.col, id }, d));
  return { docs, size: docs.length, empty: !docs.length, forEach: (fn: (d: (typeof docs)[number]) => void) => docs.forEach(fn) };
}

const readDoc = (ref: DocRef) => docSnap(ref, load()[ref.col]?.[ref.id]);
export const getDoc = async (ref: DocRef) => readDoc(ref);
export const getDocs = async (c: ColRef) => querySnap(c);
export const setDoc = async (ref: DocRef, data: Data, opts?: { merge?: boolean }) =>
  commit([{ type: 'set', ref, data, merge: opts?.merge }]);
export const updateDoc = async (ref: DocRef, data: Data) => commit([{ type: 'update', ref, data }]);
export const deleteDoc = async (ref: DocRef) => commit([{ type: 'delete', ref }]);
export const addDoc = async (c: ColRef, data: Data) => {
  const ref = doc(c);
  await setDoc(ref, data);
  return ref;
};
export const writeBatch = (_db: unknown) => {
  const writes: Write[] = [];
  return {
    set: (ref: DocRef, data: Data, opts?: { merge?: boolean }) => void writes.push({ type: 'set', ref, data, merge: opts?.merge }),
    update: (ref: DocRef, data: Data) => void writes.push({ type: 'update', ref, data }),
    delete: (ref: DocRef) => void writes.push({ type: 'delete', ref }),
    commit: async () => commit(writes),
  };
};

export function onSnapshot(ref: DocRef, cb: (s: any) => void, onError?: (e: any) => void): () => void;
export function onSnapshot(ref: ColRef, cb: (s: ReturnType<typeof querySnap>) => void, onError?: (e: any) => void): () => void;
export function onSnapshot(ref: any, cb: (s: any) => void, onError?: (e: any) => void) {
  let last: string | undefined;
  let active = true;
  const run = () => {
    if (!active) return;
    try {
      const snap: any = ref.kind === 'doc' ? readDoc(ref) : querySnap(ref);
      const sig = JSON.stringify(ref.kind === 'doc' ? snap.data() ?? null : snap.docs.map((d: any) => [d.id, d.data()]));
      if (sig === last) return;
      last = sig;
      cb(snap);
    } catch (e) {
      onError?.(e);
    }
  };
  listeners.add(run);
  queueMicrotask(run);
  return () => {
    active = false;
    listeners.delete(run);
  };
}
