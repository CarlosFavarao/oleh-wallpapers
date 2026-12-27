import { afterEach, assert, describe, expect, test } from "vitest";
import { contentFingerprint } from "./content-fingerprint";
import { entryAt } from "./entry-fixture";
import {
  type LibraryEntry,
  type LibraryStore,
  type LibraryStoreResult,
  newWallpaperId,
} from "./library-store";

function unwrap<T>(result: LibraryStoreResult<T>): T {
  assert(result.ok, "expected the store call to succeed");
  return result.value;
}

export type Cleanup = () => void | Promise<void>;
export type StoreHandle = LibraryStore | { store: LibraryStore; cleanup?: Cleanup };

export function describeLibraryStoreContract(
  name: string,
  create: () => StoreHandle | Promise<StoreHandle>,
): void {
  describe(`${name} satisfies the LibraryStore contract`, () => {
    const cleanups: Cleanup[] = [];

    async function makeStore(): Promise<LibraryStore> {
      const created = await create();
      if ("store" in created) {
        if (created.cleanup) cleanups.push(created.cleanup);
        return created.store;
      }
      return created;
    }

    afterEach(async () => {
      for (const cleanup of cleanups.splice(0)) await cleanup();
    });

    test("starts empty", async () => {
      const store = await makeStore();
      expect(unwrap(await store.list())).toEqual([]);
    });

    test("put then get returns the same entry", async () => {
      const store = await makeStore();
      const entry = entryAt(1);
      unwrap(await store.put(entry));
      expect(unwrap(await store.get(entry.id))).toEqual(entry);
    });

    test("get of an unknown id returns undefined", async () => {
      const store = await makeStore();
      expect(unwrap(await store.get(newWallpaperId()))).toBeUndefined();
    });

    test("put with an existing id replaces the entry", async () => {
      const store = await makeStore();
      const first = entryAt(1, "First");
      const second = { ...entryAt(2, "Second"), id: first.id };
      unwrap(await store.put(first));
      unwrap(await store.put(second));
      expect(unwrap(await store.get(first.id))).toEqual(second);
      expect(unwrap(await store.list())).toHaveLength(1);
    });

    test("list is ordered from the newest updatedAt to the oldest", async () => {
      const store = await makeStore();
      const [old, newest, middle] = [entryAt(10), entryAt(30), entryAt(20)];
      for (const entry of [old, newest, middle]) unwrap(await store.put(entry));
      const ids = unwrap(await store.list()).map((entry) => entry.id);
      expect(ids).toEqual([newest.id, middle.id, old.id]);
    });

    test("remove deletes the entry", async () => {
      const store = await makeStore();
      const entry = entryAt(1);
      unwrap(await store.put(entry));
      unwrap(await store.remove(entry.id));
      expect(unwrap(await store.get(entry.id))).toBeUndefined();
    });

    test("remove of an unknown id is not an error", async () => {
      const store = await makeStore();
      const result = await store.remove(newWallpaperId());
      expect(result.ok).toBe(true);
    });

    const PREVIEW = new Uint8Array([82, 73, 70, 70]);

    test("setPreview stores the preview without touching updatedAt or the order", async () => {
      const store = await makeStore();
      const [older, newer] = [entryAt(10), entryAt(20)];
      for (const entry of [older, newer]) unwrap(await store.put(entry));

      const applied = unwrap(
        await store.setPreview(older.id, contentFingerprint(older.pkg), PREVIEW),
      );

      expect(applied).toBe(true);
      const stored = unwrap(await store.get(older.id));
      expect(Array.from(stored?.pkg.preview ?? [])).toEqual(Array.from(PREVIEW));
      expect(stored?.updatedAt).toBe(10);
      expect(stored?.pkg.code).toBe(older.pkg.code);
      expect(unwrap(await store.list()).map((entry) => entry.id)).toEqual([newer.id, older.id]);
    });

    test("setPreview ignores a preview rendered for content that has since changed", async () => {
      const store = await makeStore();
      const entry = entryAt(1);
      const renderedFor = contentFingerprint(entry.pkg);
      unwrap(await store.put({ ...entry, pkg: { ...entry.pkg, code: "export default 2;" } }));

      expect(unwrap(await store.setPreview(entry.id, renderedFor, PREVIEW))).toBe(false);
      expect(unwrap(await store.get(entry.id))?.pkg.preview).toBeUndefined();
    });

    test("setPreview of an unknown id changes nothing", async () => {
      const store = await makeStore();
      const entry = entryAt(1);
      const applied = unwrap(
        await store.setPreview(newWallpaperId(), contentFingerprint(entry.pkg), PREVIEW),
      );
      expect(applied).toBe(false);
      expect(unwrap(await store.list())).toEqual([]);
    });

    function mutateCode(entry: LibraryEntry | undefined): void {
      if (!entry || Object.isFrozen(entry) || Object.isFrozen(entry.pkg)) return;
      (entry.pkg as { code: string }).code = "tampered";
    }

    test("mutating a returned entry does not change what is stored", async () => {
      const store = await makeStore();
      const entry = entryAt(1);
      const storedCode = entry.pkg.code;
      unwrap(await store.put(entry));

      mutateCode(unwrap(await store.get(entry.id)));
      mutateCode(unwrap(await store.list())[0]);

      expect(unwrap(await store.get(entry.id))?.pkg.code).toBe(storedCode);
    });

    test("mutating an entry after put does not change what is stored", async () => {
      const store = await makeStore();
      const entry = entryAt(1);
      const storedCode = entry.pkg.code;
      unwrap(await store.put(entry));
      mutateCode(entry);
      expect(unwrap(await store.get(entry.id))?.pkg.code).toBe(storedCode);
    });
  });
}
