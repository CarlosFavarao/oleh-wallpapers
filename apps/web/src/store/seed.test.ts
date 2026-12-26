import { parseManifest } from "@oleh-wallpapers/engine";
import { createMemoryLibraryStore, newWallpaperId } from "@oleh-wallpapers/ui/library-store";
import { assert, expect, test } from "vitest";
import { seedExamples } from "./seed";

async function listOf(store: ReturnType<typeof createMemoryLibraryStore>) {
  const result = await store.list();
  assert(result.ok);
  return result.value;
}

test("seedExamples stores plasma, rain, the aquarium and the lighthouse as examples at the end of the list", async () => {
  const store = createMemoryLibraryStore();
  await seedExamples(store);
  const entries = await listOf(store);
  expect(entries.map((entry) => entry.id)).toEqual([
    "example-plasma",
    "example-rain",
    "example-aquarium",
    "example-lighthouse",
  ]);
  expect(entries.every((entry) => entry.origin === "example")).toBe(true);
  expect(entries.map((entry) => entry.updatedAt)).toEqual([4, 3, 2, 1]);
});

test("seedExamples twice leaves only four examples", async () => {
  const store = createMemoryLibraryStore();
  await seedExamples(store);
  await seedExamples(store);
  expect(await listOf(store)).toHaveLength(4);
});

test("seedExamples overwrites an edited example and keeps user entries", async () => {
  const store = createMemoryLibraryStore();
  await seedExamples(store);
  const [example] = await listOf(store);
  assert(example);
  const manifest = parseManifest({ ...example.pkg.manifest, name: "Edited" });
  assert(manifest.ok);
  await store.put({ ...example, pkg: { ...example.pkg, manifest: manifest.value, code: "x" } });
  const mine = { ...example, id: newWallpaperId(), origin: "user" as const, updatedAt: 5 };
  await store.put(mine);

  await seedExamples(store);

  const entries = await listOf(store);
  expect(entries).toHaveLength(5);
  expect(entries.find((entry) => entry.id === mine.id)).toEqual(mine);
  const restored = entries.find((entry) => entry.id === example.id);
  expect(restored?.pkg.code).not.toBe("x");
});
