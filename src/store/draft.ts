import type { Edits } from "../imaging/types";

/** A page of the scan in progress. Saved so nothing is lost if the system closes the app. */
export interface DraftPage {
  id: string;
  order: number;
  source: Blob;
  preview: Blob;
  edits: Edits;
}

const STORE = "pages";

function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("flatleaf", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transaction<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>) {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = run(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function loadDraft(): Promise<DraftPage[]> {
  const pages = await transaction<DraftPage[]>("readonly", (s) => s.getAll());
  return pages.sort((a, b) => a.order - b.order);
}

export const savePage = (page: DraftPage) => transaction("readwrite", (s) => s.put(page));
export const removePage = (id: string) => transaction("readwrite", (s) => s.delete(id));
export const clearDraft = () => transaction("readwrite", (s) => s.clear());

/** Returns the pages with one moved a step earlier (-1) or later (1). */
export function move(pages: DraftPage[], id: string, step: -1 | 1): DraftPage[] {
  const from = pages.findIndex((p) => p.id === id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= pages.length) return pages;
  const next = [...pages];
  [next[from], next[to]] = [next[to]!, next[from]!];
  return next.map((page, order) => ({ ...page, order }));
}
