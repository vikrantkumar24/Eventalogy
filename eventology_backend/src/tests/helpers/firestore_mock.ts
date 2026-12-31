/**
 * In-memory Firestore mock for targeted Platform V2 unit/route tests.
 * Supports the subset of Firestore used by the services under test:
 * collection().doc(), collection().add(), where (==, array-contains, in),
 * limit, orderBy, get/set/update/delete, runTransaction, batch.
 */

export interface MockDocSnapshot {
  id: string;
  exists: boolean;
  data: () => any;
}

export interface MockQuerySnapshot {
  docs: MockDocSnapshot[];
  empty: boolean;
  size: number;
  forEach: (cb: (doc: MockDocSnapshot) => void) => void;
}

function clone<T>(value: T): T {
  if (value === null || value === undefined) return value;
  return JSON.parse(JSON.stringify(value));
}

export function createFirestoreMock() {
  const store: Record<string, Record<string, any>> = {};
  let autoId = 0;

  function toSnap(id: string, data: any): MockDocSnapshot {
    return {
      id,
      exists: Boolean(data),
      data: () => (data ? clone(data) : undefined),
    };
  }

  function matches(data: Record<string, any>, filters: Array<{ field: string; op: string; value: any }>) {
    return filters.every((f) => {
      const v = data?.[f.field];
      if (f.op === "==") return v === f.value;
      if (f.op === "!=") return v !== f.value;
      if (f.op === "array-contains") return Array.isArray(v) && v.includes(f.value);
      if (f.op === "in") return Array.isArray(f.value) && f.value.includes(v);
      if (f.op === ">=") return v >= f.value;
      if (f.op === "<=") return v <= f.value;
      if (f.op === ">") return v > f.value;
      if (f.op === "<") return v < f.value;
      return true;
    });
  }

  function queryStore(
    col: string,
    filters: Array<{ field: string; op: string; value: any }>,
    max: number | undefined,
    orders: Array<{ field: string; dir: "asc" | "desc" }>
  ): MockQuerySnapshot {
    let rows = Object.entries(store[col] || {}).filter(([, data]) => matches(data, filters));
    if (orders.length > 0) {
      rows = [...rows].sort(([, a], [, b]) => {
        for (const o of orders) {
          const av = a?.[o.field];
          const bv = b?.[o.field];
          if (av === bv) continue;
          const cmp = String(av ?? "").localeCompare(String(bv ?? ""));
          return o.dir === "desc" ? -cmp : cmp;
        }
        return 0;
      });
    }
    if (typeof max === "number") rows = rows.slice(0, max);
    const docs = rows.map(([id, data]) => toSnap(id, data));
    return {
      docs,
      empty: docs.length === 0,
      size: docs.length,
      forEach: (cb: (doc: MockDocSnapshot) => void) => docs.forEach(cb),
    };
  }

  function makeDocRef(col: string, id?: string) {
    const docId = id || `${col}_auto_${++autoId}`;
    return {
      id: docId,
      get: async () => {
        const data = store[col]?.[docId];
        return toSnap(docId, data);
      },
      set: async (data: any, options?: { merge?: boolean }) => {
        store[col] = store[col] || {};
        if (options?.merge && store[col][docId]) {
          store[col][docId] = { ...store[col][docId], ...clone(data) };
        } else {
          store[col][docId] = clone(data);
        }
      },
      update: async (data: any) => {
        store[col] = store[col] || {};
        if (!store[col][docId]) throw new Error(`Missing ${col}/${docId}`);
        store[col][docId] = { ...store[col][docId], ...clone(data) };
      },
      delete: async () => {
        if (store[col]) delete store[col][docId];
      },
    };
  }

  function makeQuery(
    col: string,
    filters: Array<{ field: string; op: string; value: any }> = [],
    max: number | undefined = undefined,
    orders: Array<{ field: string; dir: "asc" | "desc" }> = []
  ): any {
    const q: any = {
      where: (field: string, op: string, value: any) =>
        makeQuery(col, [...filters, { field, op, value }], max, orders),
      limit: (n: number) => makeQuery(col, filters, n, orders),
      orderBy: (field: string, dir: string = "asc") =>
        makeQuery(col, filters, max, [...orders, { field, dir: dir === "desc" ? "desc" : "asc" }]),
      get: async () => queryStore(col, filters, max, orders),
      count: async () => ({ data: () => ({ count: queryStore(col, filters, max, orders).size }) }),
    };
    return q;
  }

  const db: any = {
    collection: (col: string) => {
      const base = makeQuery(col);
      return Object.assign(base, {
        doc: (id?: string) => makeDocRef(col, id),
        add: async (data: any) => {
          const ref = makeDocRef(col);
          await ref.set(data);
          return ref;
        },
      });
    },
    runTransaction: async (cb: any) => {
      const tx = {
        get: async (ref: any) => ref.get(),
        set: (ref: any, data: any) => ref.set(data),
        update: (ref: any, data: any) => ref.update(data),
        delete: (ref: any) => ref.delete(),
      };
      return cb(tx);
    },
    batch: () => {
      const ops: Array<() => Promise<any>> = [];
      return {
        set: (ref: any, data: any, opts?: any) => ops.push(() => ref.set(data, opts)),
        update: (ref: any, data: any) => ops.push(() => ref.update(data)),
        delete: (ref: any) => ops.push(() => ref.delete()),
        commit: async () => {
          for (const op of ops) await op();
        },
      };
    },
  };

  return {
    store,
    db,
    reset: () => {
      for (const key of Object.keys(store)) delete store[key];
      autoId = 0;
    },
    seed: (col: string, id: string, data: any) => {
      store[col] = store[col] || {};
      store[col][id] = clone(data);
    },
    get: (col: string, id: string) => store[col]?.[id],
    all: (col: string) => Object.values(store[col] || {}),
  };
}
