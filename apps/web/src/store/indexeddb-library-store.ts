import {
  contentFingerprint,
  type LibraryEntry,
  type LibraryStore,
  type LibraryStoreError,
  type LibraryStoreResult,
  type WallpaperId,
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
    // Commits at once so a write started in pagehide is not lost: https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction/commit
    if (mode === "readwrite") transaction.commit();
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error ?? request.error);
    transaction.onerror = () => reject(transaction.error ?? request.error);
  });
}

function replacePreview(
  database: IDBDatabase,
  id: WallpaperId,
  fingerprint: string,
  preview: Uint8Array<ArrayBuffer>,
): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    let applied = false;
    const read = store.get(id);
    read.onsuccess = () => {
      if (read.result === undefined) return;
      const entry = fromRecord(read.result);
      if (!entry.ok || contentFingerprint(entry.value.pkg) !== fingerprint) return;
      store.put(toRecord({ ...entry.value, pkg: { ...entry.value.pkg, preview } }));
      applied = true;
    };
    transaction.oncomplete = () => resolve(applied);
    transaction.onabort = () => reject(transaction.error ?? read.error);
    transaction.onerror = () => reject(transaction.error ?? read.error);
  });
}

export function createIndexedDbLibraryStore(
  options: IndexedDbLibraryStoreOptions = {},
): LibraryStore {
  const dbName = options.dbName ?? DEFAULT_DB_NAME;

  let connection: IDBDatabase | undefined;
  let opening: Promise<IDBDatabase> | undefined;

  function release(database: IDBDatabase): void {
    database.close();
    if (connection === database) {
      connection = undefined;
      opening = undefined;
    }
  }

  function connect(): Promise<IDBDatabase> {
    opening ??= openDatabase(dbName).then(
      (database) => {
        database.onversionchange = () => release(database);
        database.onclose = () => release(database);
        connection = database;
        return database;
      },
      (cause: unknown) => {
        opening = undefined;
        throw cause;
      },
    );
    return opening;
  }

  async function access<T>(
    mode: IDBTransactionMode,
    work: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<LibraryStoreResult<T>> {
    try {
      const database = connection ?? (await connect());
      return { ok: true, value: await runTransaction(database, mode, work) };
    } catch (cause) {
      return { ok: false, error: toStoreError(cause) };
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
    async setPreview(id, fingerprint, preview) {
      try {
        const database = connection ?? (await connect());
        return { ok: true, value: await replacePreview(database, id, fingerprint, preview) };
      } catch (cause) {
        return { ok: false, error: toStoreError(cause) };
      }
    },
  };
}
