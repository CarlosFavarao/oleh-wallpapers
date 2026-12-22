import type {
  LibraryEntry,
  LibraryStore,
  LibraryStoreError,
  LibraryStoreResult,
  WallpaperId,
} from "@oleh-wallpapers/ui/library-store";
import { fromRecord, toRecord } from "./library-record";

const DEFAULT_DB_NAME = "oleh-wallpapers";
const STORE_NAME = "library";
const DB_VERSION = 1;

export type IndexedDbLibraryStoreOptions = { readonly dbName?: string };

function toStoreError(cause: unknown): LibraryStoreError {
  const fields = typeof cause === "object" && cause !== null ? cause : {};
  const name = "name" in fields ? fields.name : undefined;
  const message = "message" in fields ? String(fields.message) : String(cause);
  if (name === "QuotaExceededError") return { kind: "quota", message };
  return { kind: "unavailable", message };
}

function openDatabase(dbName: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, DB_VERSION);
    let abandoned = false;
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME, { keyPath: "id" });
    };
    request.onsuccess = () => {
      if (abandoned) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      abandoned = true;
      reject(new Error("The database is blocked by another connection"));
    };
  });
}

function runTransaction<T>(
  database: IDBDatabase,
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, mode);
    const request = work(transaction.objectStore(STORE_NAME));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error ?? request.error);
    transaction.onerror = () => reject(transaction.error ?? request.error);
  });
}

export function createIndexedDbLibraryStore(
  options: IndexedDbLibraryStoreOptions = {},
): LibraryStore {
  const dbName = options.dbName ?? DEFAULT_DB_NAME;

  async function access<T>(
    mode: IDBTransactionMode,
    work: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<LibraryStoreResult<T>> {
    let database: IDBDatabase | undefined;
    try {
      database = await openDatabase(dbName);
      return { ok: true, value: await runTransaction(database, mode, work) };
    } catch (cause) {
      return { ok: false, error: toStoreError(cause) };
    } finally {
      database?.close();
    }
  }

  return {
    async list() {
      const records = await access("readonly", (store) => store.getAll());
      if (!records.ok) return records;
      const entries: LibraryEntry[] = [];
      for (const record of records.value) {
        const entry = fromRecord(record);
        if (entry.ok) entries.push(entry.value);
      }
      return { ok: true, value: entries.sort((a, b) => b.updatedAt - a.updatedAt) };
    },
    async get(id: WallpaperId) {
      const record = await access<unknown>("readonly", (store) => store.get(id));
      if (!record.ok) return record;
      if (record.value === undefined) return { ok: true, value: undefined };
      return fromRecord(record.value);
    },
    async put(entry) {
      const result = await access("readwrite", (store) => store.put(toRecord(entry)));
      return result.ok ? { ok: true, value: undefined } : result;
    },
    async remove(id) {
      const result = await access("readwrite", (store) => store.delete(id));
      return result.ok ? { ok: true, value: undefined } : result;
    },
  };
}
