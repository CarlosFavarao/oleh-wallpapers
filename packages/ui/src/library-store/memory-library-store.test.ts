import { expect, test } from "vitest";
import { describeLibraryStoreContract } from "./contract";
import { entryAt } from "./entry-fixture";
import { newWallpaperId } from "./library-store";
import { createMemoryLibraryStore } from "./memory-library-store";

describeLibraryStoreContract("createMemoryLibraryStore", () => createMemoryLibraryStore());

test("starts with the initial entries", async () => {
  const entry = entryAt(5, "A", "example");
  const store = createMemoryLibraryStore([entry]);
  const result = await store.get(entry.id);
  expect(result.ok && result.value).toEqual(entry);
});

test("newWallpaperId returns distinct ids", () => {
  expect(newWallpaperId()).not.toBe(newWallpaperId());
});
