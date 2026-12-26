import { expect, test } from "vitest";
import { bundledPackage } from "./bundled-wallpapers";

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
