import { parseManifest } from "@oleh-wallpapers/engine";
import { expect, test, vi } from "vitest";
import { bundledPackage, EXAMPLES } from "./bundled-wallpapers";

vi.mock("@oleh-wallpapers/engine", async (importOriginal) => {
  const engine = await importOriginal<typeof import("@oleh-wallpapers/engine")>();
  return { ...engine, parseManifest: vi.fn(engine.parseManifest) };
});

const manifestsParsedOnImport = vi.mocked(parseManifest).mock.calls.length;

const MANIFEST = { apiVersion: 1, id: "demo", name: "Demo", version: "1.0.0", author: "Me" };
const FISH = { spriteVersion: 1, width: 3, height: 1, chars: ["><>"], fg: ["ff9f43ff9f43ff9f43"] };

test("a package without sprites has no sprites field", () => {
  expect(bundledPackage(MANIFEST, "export function main() {}")).not.toHaveProperty("sprites");
});

test("sprites are named after their file and sorted by name", () => {
  const pkg = bundledPackage(MANIFEST, "export function frame() {}", undefined, {
    "../demo/sprites/shark.json": FISH,
    "../demo/sprites/fish.json": FISH,
  });
  expect(pkg.sprites?.map((sprite) => sprite.name)).toEqual(["fish", "shark"]);
  expect(pkg.sprites?.[0]?.chars).toEqual(Uint32Array.from([0x3e, 0x3c, 0x3e]));
});

test("an invalid bundled sprite fails with its file", () => {
  expect(() =>
    bundledPackage(MANIFEST, "export function frame() {}", undefined, {
      "../demo/sprites/fish.json": { ...FISH, width: 4 },
    }),
  ).toThrow("sprites/fish.json");
});

test("importing the examples parses none of them", () => {
  expect(manifestsParsedOnImport).toBe(0);
});

test("an example is parsed on its first load and reused after that", () => {
  const [example] = EXAMPLES;
  if (!example) throw new Error("no bundled examples");
  vi.mocked(parseManifest).mockClear();

  const first = example.load();
  const again = example.load();

  expect(parseManifest).toHaveBeenCalledTimes(1);
  expect(again).toBe(first);
});

test("each example id is the id of its parsed manifest", () => {
  for (const example of EXAMPLES) expect(example.load().manifest.id).toBe(example.id);
});

test("every example points at the preview.webp of its folder and loads without bytes", () => {
  for (const example of EXAMPLES) {
    expect(example.previewUrl, example.id).toContain(`/${example.id}/preview.webp`);
    expect(example.load().preview, example.id).toBeUndefined();
  }
});
