import { assert, expect, test } from "vitest";
import { createMemoryLibraryStore, type LibraryStore, newWallpaperId } from "../library-store";
import { bootStudio } from "./boot";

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
  const boot = await bootStudio(() => createMemoryLibraryStore());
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
  const boot = await bootStudio(() => alphabetical);
  expect(boot.initial.id).toBe("example-plasma");
});

test("opens the most recent user entry", async () => {
  const store = createMemoryLibraryStore();
  const first = await bootStudio(() => store);
  const older = { ...first.initial, id: newWallpaperId(), origin: "user", updatedAt: 5 } as const;
  const newer = { ...first.initial, id: newWallpaperId(), origin: "user", updatedAt: 9 } as const;
  await store.put(older);
  await store.put(newer);
  const boot = await bootStudio(() => store);
  expect(boot.initial.id).toBe(newer.id);
});

test("falls back to an in-memory library when storage is unavailable", async () => {
  const boot = await bootStudio(brokenStore);
  expect(boot.persistent).toBe(false);
  expect(boot.initial.id).toBe("example-plasma");
  const listed = await boot.store.list();
  assert(listed.ok);
  expect(listed.value.map((entry) => entry.id)).toContain("example-rain");
});
