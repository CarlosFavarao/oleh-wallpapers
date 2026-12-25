import "fake-indexeddb/auto";
import { parseGraph, parseManifest } from "@oleh-wallpapers/engine";
import { type LibraryEntry, newWallpaperId } from "@oleh-wallpapers/ui/library-store";
import { describeLibraryStoreContract } from "@oleh-wallpapers/ui/library-store/contract";
import nodesGraphJson from "@oleh-wallpapers/wallpapers/templates/nodes/graph.json";
import { afterEach, assert, expect, test, vi } from "vitest";
import { createIndexedDbLibraryStore } from "./indexeddb-library-store";
import { toRecord } from "./library-record";

function entryAt(updatedAt: number): LibraryEntry {
  const manifest = parseManifest({
    apiVersion: 1,
    id: "rain",
    name: "Rain",
    version: "1.0.0",
    author: "Me",
  });
  assert(manifest.ok, "expected the fixture manifest to be valid");
  return {
    id: newWallpaperId(),
    origin: "user",
    updatedAt,
    pkg: { manifest: manifest.value, code: "export default {};" },
  };
}

function deleteDatabase(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

let counter = 0;
function freshName(): string {
  counter += 1;
  return `test-${counter}-${crypto.randomUUID()}`;
}

describeLibraryStoreContract("createIndexedDbLibraryStore", () => {
  const dbName = freshName();
  return {
    store: createIndexedDbLibraryStore({ dbName }),
    cleanup: () => deleteDatabase(dbName),
  };
});

afterEach(() => {
  vi.restoreAllMocks();
});

function writeRaw(dbName: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(dbName, 1);
    open.onupgradeneeded = () => open.result.createObjectStore("library", { keyPath: "id" });
    open.onsuccess = () => {
      const database = open.result;
      const transaction = database.transaction("library", "readwrite");
      transaction.objectStore("library").put(value);
      transaction.oncomplete = () => {
        database.close();
        resolve();
      };
      transaction.onerror = () => reject(transaction.error);
    };
  });
}

test("a corrupt record is hidden from list and reported by get", async () => {
  const dbName = freshName();
  const store = createIndexedDbLibraryStore({ dbName });
  const good = entryAt(1);
  const bad = { ...toRecord(entryAt(2)), manifest: { apiVersion: 1 } };
  await store.put(good);
  await writeRaw(dbName, bad);

  const listed = await store.list();
  assert(listed.ok);
  expect(listed.value.map((entry) => entry.id)).toEqual([good.id]);

  const fetched = await store.get(bad.id as LibraryEntry["id"]);
  expect(fetched).toMatchObject({ ok: false, error: { kind: "corrupt" } });
  await deleteDatabase(dbName);
});

test("a record with an invalid id is corrupt", async () => {
  const dbName = freshName();
  const store = createIndexedDbLibraryStore({ dbName });
  const bad = { ...toRecord(entryAt(2)), id: "../etc" };
  await writeRaw(dbName, bad);
  const fetched = await store.get(bad.id as LibraryEntry["id"]);
  expect(fetched).toMatchObject({ ok: false, error: { kind: "corrupt" } });
  await deleteDatabase(dbName);
});

test("a quota error becomes a quota result", async () => {
  const dbName = freshName();
  const store = createIndexedDbLibraryStore({ dbName });
  vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
  const result = await store.put(entryAt(1));
  expect(result).toMatchObject({ ok: false, error: { kind: "quota" } });
  vi.restoreAllMocks();
  await deleteDatabase(dbName);
});

test("a database that cannot open becomes unavailable", async () => {
  vi.spyOn(indexedDB, "open").mockImplementation(() => {
    throw new DOMException("denied", "SecurityError");
  });
  const store = createIndexedDbLibraryStore({ dbName: freshName() });
  expect(await store.list()).toMatchObject({ ok: false, error: { kind: "unavailable" } });
  expect(await store.put(entryAt(1))).toMatchObject({ ok: false, error: { kind: "unavailable" } });
});

test("a preview survives the round trip", async () => {
  const dbName = freshName();
  const store = createIndexedDbLibraryStore({ dbName });
  const entry = entryAt(1);
  const withPreview = {
    ...entry,
    pkg: { ...entry.pkg, preview: new Uint8Array([1, 2, 3]), readme: "hi" },
  };
  await store.put(withPreview);
  const fetched = await store.get(entry.id);
  expect(fetched).toEqual({ ok: true, value: withPreview });
  await deleteDatabase(dbName);
});

test("a put on an open connection starts its transaction synchronously", async () => {
  const dbName = freshName();
  const store = createIndexedDbLibraryStore({ dbName });
  await store.put(entryAt(1));
  const started = vi.spyOn(IDBDatabase.prototype, "transaction");
  const pending = store.put(entryAt(2));
  expect(started).toHaveBeenCalledOnce();
  expect(await pending).toEqual({ ok: true, value: undefined });
  vi.restoreAllMocks();
  await deleteDatabase(dbName);
});

test("an open connection does not block deleting the database and reopens afterwards", async () => {
  const dbName = freshName();
  const store = createIndexedDbLibraryStore({ dbName });
  await store.put(entryAt(1));
  await deleteDatabase(dbName);
  const listed = await store.list();
  expect(listed).toEqual({ ok: true, value: [] });
  await deleteDatabase(dbName);
});

test("a write commits its transaction explicitly", async () => {
  const dbName = freshName();
  const store = createIndexedDbLibraryStore({ dbName });
  const commit = vi.spyOn(IDBTransaction.prototype, "commit");
  await store.put(entryAt(1));
  expect(commit).toHaveBeenCalledOnce();
  await store.list();
  expect(commit).toHaveBeenCalledOnce();
  vi.restoreAllMocks();
  await deleteDatabase(dbName);
});

function entryWithGraph(updatedAt: number): LibraryEntry {
  const graph = parseGraph(nodesGraphJson);
  assert(graph.ok, "expected the fixture graph to be valid");
  const base = entryAt(updatedAt);
  return { ...base, pkg: { ...base.pkg, graph: graph.value } };
}

test("a graph goes into the database and comes back", async () => {
  const dbName = freshName();
  const store = createIndexedDbLibraryStore({ dbName });
  const entry = entryWithGraph(1);
  await store.put(entry);
  const fetched = await store.get(entry.id);
  assert(fetched.ok);
  expect(fetched.value?.pkg.graph).toEqual(entry.pkg.graph);
  await deleteDatabase(dbName);
});

test("an entry without a graph comes back without one", async () => {
  const dbName = freshName();
  const store = createIndexedDbLibraryStore({ dbName });
  const entry = entryAt(1);
  await store.put(entry);
  const fetched = await store.get(entry.id);
  assert(fetched.ok);
  expect(fetched.value && "graph" in fetched.value.pkg).toBe(false);
  await deleteDatabase(dbName);
});

test("a record with an invalid graph is corrupt", async () => {
  const dbName = freshName();
  const store = createIndexedDbLibraryStore({ dbName });
  const bad = { ...toRecord(entryWithGraph(2)), graph: { graphVersion: 2, nodes: [], edges: [] } };
  await writeRaw(dbName, bad);
  const fetched = await store.get(bad.id as LibraryEntry["id"]);
  expect(fetched).toMatchObject({ ok: false, error: { kind: "corrupt" } });
  const listed = await store.list();
  assert(listed.ok);
  expect(listed.value).toEqual([]);
  await deleteDatabase(dbName);
});
