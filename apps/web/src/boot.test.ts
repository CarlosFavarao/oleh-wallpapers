import { bootStudio } from "@oleh-wallpapers/ui/studio";
import { expect, test } from "vitest";
import { createIndexedDbLibraryStore } from "./store/indexeddb-library-store";

test("falls back when IndexedDB does not exist in the environment", async () => {
  const boot = await bootStudio(createIndexedDbLibraryStore);
  expect(boot.persistent).toBe(false);
});
