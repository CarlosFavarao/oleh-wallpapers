import { createMemoryLibraryStore, type LibraryStore, newWallpaperId } from "@oleh-wallpapers/ui";
import { assert, expect, test } from "vitest";
import { bootPlayground } from "./boot";

const UNAVAILABLE = { ok: false, error: { kind: "unavailable", message: "No storage." } } as const;

function brokenStore(): LibraryStore {
  return {
    list: async () => UNAVAILABLE,
    get: async () => UNAVAILABLE,
    put: async () => UNAVAILABLE,
    remove: async () => UNAVAILABLE,
    setPreview: async () => UNAVAILABLE,
  };
}

test("opens the first example in an empty library", async () => {
  const boot = await bootPlayground(() => createMemoryLibraryStore());
  expect(boot.persistent).toBe(true);
  expect(boot.initial.origin).toBe("example");
  expect(boot.initial.id).toBe("example-plasma");
});

test("opens Plasma when the store lists the examples in key order", async () => {
  const memory = createMemoryLibraryStore();
  const alphabetical: LibraryStore = {
    ...memory,
    list: async () => {
      const listed = await memory.list();
      if (!listed.ok) return listed;
      return { ok: true, value: [...listed.value].sort((a, b) => a.id.localeCompare(b.id)) };
    },
  };
  const boot = await bootPlayground(() => alphabetical);
  expect(boot.initial.id).toBe("example-plasma");
});

test("opens the most recent user entry", async () => {
  const store = createMemoryLibraryStore();
  const first = await bootPlayground(() => store);
  const older = { ...first.initial, id: newWallpaperId(), origin: "user", updatedAt: 5 } as const;
  const newer = { ...first.initial, id: newWallpaperId(), origin: "user", updatedAt: 9 } as const;
  await store.put(older);
  await store.put(newer);
  const boot = await bootPlayground(() => store);
  expect(boot.initial.id).toBe(newer.id);
});

test("falls back to an in-memory library when storage is unavailable", async () => {
  const boot = await bootPlayground(brokenStore);
  expect(boot.persistent).toBe(false);
  expect(boot.initial.id).toBe("example-plasma");
  const listed = await boot.store.list();
  assert(listed.ok);
  expect(listed.value.map((entry) => entry.id)).toContain("example-rain");
});

test("falls back when IndexedDB does not exist in the environment", async () => {
  const { createIndexedDbLibraryStore } = await import("../store/indexeddb-library-store");
  const boot = await bootPlayground(createIndexedDbLibraryStore);
  expect(boot.persistent).toBe(false);
});
