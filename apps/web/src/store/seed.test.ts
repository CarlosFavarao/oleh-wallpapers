import { readdirSync } from "node:fs";
import { join } from "node:path";
import { parseManifest } from "@oleh-wallpapers/engine";
import { createMemoryLibraryStore, newWallpaperId } from "@oleh-wallpapers/ui/library-store";
import { assert, expect, test } from "vitest";
import { seedExamples } from "./seed";

async function listOf(store: ReturnType<typeof createMemoryLibraryStore>) {
  const result = await store.list();
  assert(result.ok);
  return result.value;
}

test("seedExamples stores plasma, rain, the aquarium, the lighthouse, the clock, the braille plasma, the flow field, the night rain, the starfield and the lava lamp as examples at the end of the list", async () => {
  const store = createMemoryLibraryStore();
  await seedExamples(store);
  const entries = await listOf(store);
  expect(entries.map((entry) => entry.id)).toEqual([
    "example-plasma",
    "example-rain",
    "example-aquarium",
    "example-lighthouse",
    "example-clock",
    "example-braille-plasma",
    "example-flow-field",
    "example-deep-rain",
    "example-starfield",
    "example-lava-lamp",
  ]);
  expect(entries.every((entry) => entry.origin === "example")).toBe(true);
  expect(entries.map((entry) => entry.updatedAt)).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
});

test("seedExamples twice leaves only ten examples", async () => {
  const store = createMemoryLibraryStore();
  await seedExamples(store);
  await seedExamples(store);
  expect(await listOf(store)).toHaveLength(10);
});

test("seedExamples overwrites an edited example and keeps user entries", async () => {
  const store = createMemoryLibraryStore();
  await seedExamples(store);
  const [example] = await listOf(store);
  assert(example);
  const manifest = parseManifest({ ...example.pkg.manifest, name: "Edited" });
  assert(manifest.ok);
  await store.put({ ...example, pkg: { ...example.pkg, manifest: manifest.value, code: "x" } });
  const mine = { ...example, id: newWallpaperId(), origin: "user" as const, updatedAt: 10 };
  await store.put(mine);

  await seedExamples(store);

  const entries = await listOf(store);
  expect(entries).toHaveLength(11);
  expect(entries.find((entry) => entry.id === mine.id)).toEqual(mine);
  const restored = entries.find((entry) => entry.id === example.id);
  expect(restored?.pkg.code).not.toBe("x");
});

const AQUARIUM_SPRITES = join(
  import.meta.dirname,
  "../../../../packages/wallpapers/src/aquarium/sprites",
);

test("the seeded aquarium carries its graph and every sprite of its folder", async () => {
  const store = createMemoryLibraryStore();
  await seedExamples(store);
  const aquarium = (await listOf(store)).find((entry) => entry.id === "example-aquarium");
  expect(aquarium?.pkg.graph?.nodes.length).toBeGreaterThan(0);
  expect(aquarium?.pkg.sprites?.map((sprite) => `${sprite.name}.json`)).toEqual(
    readdirSync(AQUARIUM_SPRITES).sort(),
  );
});

test("seeding again restores the aquarium sprites without duplicating them", async () => {
  const store = createMemoryLibraryStore();
  await seedExamples(store);
  const aquarium = (await listOf(store)).find((entry) => entry.id === "example-aquarium");
  assert(aquarium?.pkg.sprites);
  const [kept] = aquarium.pkg.sprites;
  assert(kept);
  await store.put({ ...aquarium, pkg: { ...aquarium.pkg, sprites: [kept] } });

  await seedExamples(store);

  const entries = await listOf(store);
  const restored = entries.filter((entry) => entry.id === "example-aquarium");
  expect(restored).toHaveLength(1);
  expect(restored[0]?.pkg.sprites).toHaveLength(aquarium.pkg.sprites.length);
});
