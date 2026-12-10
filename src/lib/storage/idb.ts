"use client";

/**
 * Minimal IndexedDB wrapper for larger records (generated reports).
 * Falls back to an in-memory map if IndexedDB is unavailable.
 */

const DB_NAME = "japaplan";
const DB_VERSION = 1;
export const REPORTS = "reports";

const memory = new Map<string, unknown>();

function open(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      // Version 1: reports store. Add new stores in later versions here.
      if (!db.objectStoreNames.contains(REPORTS)) db.createObjectStore(REPORTS, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
    req.onblocked = () => resolve(null);
  });
}

function tx<T>(store: string, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  return open().then(
    (db) =>
      new Promise<T | undefined>((resolve, reject) => {
        if (!db) return resolve(undefined);
        const t = db.transaction(store, mode);
        const req = run(t.objectStore(store));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }),
  );
}

export async function idbPut<T extends { id: string }>(store: string, value: T): Promise<void> {
  const db = await open();
  if (!db) {
    memory.set(`${store}:${value.id}`, value);
    return;
  }
  await tx(store, "readwrite", (s) => s.put(value));
}

export async function idbGet<T>(store: string, id: string): Promise<T | undefined> {
  const db = await open();
  if (!db) return memory.get(`${store}:${id}`) as T | undefined;
  return (await tx<T>(store, "readonly", (s) => s.get(id) as IDBRequest<T>)) ?? undefined;
}

export async function idbAll<T>(store: string): Promise<T[]> {
  const db = await open();
  if (!db) return [...memory.entries()].filter(([k]) => k.startsWith(`${store}:`)).map(([, v]) => v as T);
  return ((await tx<T[]>(store, "readonly", (s) => s.getAll() as IDBRequest<T[]>)) ?? []) as T[];
}

export async function idbDelete(store: string, id: string): Promise<void> {
  const db = await open();
  if (!db) {
    memory.delete(`${store}:${id}`);
    return;
  }
  await tx(store, "readwrite", (s) => s.delete(id));
}

export async function idbClear(store: string): Promise<void> {
  const db = await open();
  if (!db) {
    for (const k of [...memory.keys()]) if (k.startsWith(`${store}:`)) memory.delete(k);
    return;
  }
  await tx(store, "readwrite", (s) => s.clear());
}
