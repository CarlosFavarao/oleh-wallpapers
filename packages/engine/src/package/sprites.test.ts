import { strToU8, unzipSync, zipSync } from "fflate";
import { assert, describe, expect, it } from "vitest";
import { encodeSprite, parseSprite, type Sprite } from "../sprite/sprite";
import { readPackage, type WallpaperPackage, writePackage } from "./package";

const manifest = {
  apiVersion: 1,
  id: "aquarium",
  name: "Aquarium",
  version: "1.0.0",
  author: "Me",
  params: {},
};

const FISH = {
  spriteVersion: 1,
  width: 4,
  height: 2,
  chars: ["><> ", " ~~ "],
  fg: ["ff9f43ff9f43ff9f43------", "------7fd4ff7fd4ff------"],
};

function zip(files: Record<string, string>): Uint8Array {
  return zipSync({
    "manifest.json": strToU8(JSON.stringify(manifest)),
    "main.js": strToU8("export function main() {}"),
    ...Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)])),
  });
}

function rejection(files: Record<string, string>) {
  const result = readPackage(zip(files));
  assert(!result.ok, "expected the package to be rejected");
  return result.error;
}

function sprite(name: string): Sprite {
  const parsed = parseSprite(name, FISH);
  assert(parsed.ok, "the fixture sprite should parse");
  return parsed.value;
}

function basePackage(sprites?: Sprite[]): WallpaperPackage {
  const read = readPackage(zip({}));
  assert(read.ok, "the base package should parse");
  return sprites ? { ...read.value, sprites } : read.value;
}

describe("sprites in a package", () => {
  it("reads decoded sprites sorted by name", () => {
    const result = readPackage(
      zip({
        "sprites/shark.json": JSON.stringify(FISH),
        "sprites/fish.json": JSON.stringify(FISH),
      }),
    );
    assert(result.ok, "the package should be accepted");
    expect(result.value.sprites?.map((s) => s.name)).toEqual(["fish", "shark"]);
    expect(result.value.sprites?.[0]?.chars).toBeInstanceOf(Uint32Array);
  });

  it("has no sprites field without a sprites folder", () => {
    const result = readPackage(zip({}));
    assert(result.ok, "the package should be accepted");
    expect(result.value.sprites).toBeUndefined();
  });

  it("ignores the bare sprites/ folder entry", () => {
    const bytes = zipSync({
      "manifest.json": strToU8(JSON.stringify(manifest)),
      "main.js": strToU8("export function main() {}"),
      "sprites/": new Uint8Array(0),
      "sprites/fish.json": strToU8(JSON.stringify(FISH)),
    });
    expect(readPackage(bytes).ok).toBe(true);
  });

  it("names the file and the field of an invalid sprite", () => {
    const broken = { ...FISH, chars: ["><> ", " ~~"] };
    expect(rejection({ "sprites/fish.json": JSON.stringify(broken) })).toEqual([
      { file: "sprites/fish.json", message: "chars.1: must have 4 characters, got 3" },
    ]);
  });

  it("rejects a sprite with unknown keys", () => {
    expect(rejection({ "sprites/fish.json": JSON.stringify({ ...FISH, extra: true }) })).toEqual([
      { file: "sprites/fish.json", message: "has unknown keys: extra" },
    ]);
  });

  it("rejects a sprite that is not JSON", () => {
    const [error] = rejection({ "sprites/fish.json": "{" });
    expect(error?.file).toBe("sprites/fish.json");
    expect(error?.message).toMatch(/^is not valid JSON/);
  });

  it.each(["sprites/Fish.json", "sprites/-fish.json", `sprites/${"a".repeat(33)}.json`])(
    "rejects the sprite name %s",
    (name) => {
      const [error] = rejection({ [name]: JSON.stringify(FISH) });
      expect(error?.file).toBe(name);
      expect(error?.message).toMatch(/sprites must be sprites\/<name>\.json/);
    },
  );

  it.each(["sprites/fish.png", "sprites/fish", "sprites/inner/fish.json", "sprites/main.js"])(
    "rejects the file %s",
    (name) => {
      expect(rejection({ [name]: "x" })[0]?.file).toBe(name);
    },
  );

  it("accepts 32 sprites and rejects the 33rd", () => {
    const files = (count: number) =>
      Object.fromEntries(
        Array.from({ length: count }, (_, i) => [`sprites/s${i}.json`, JSON.stringify(FISH)]),
      );
    expect(readPackage(zip(files(32))).ok).toBe(true);
    expect(rejection(files(33))).toEqual([
      { file: "sprites/s32.json", message: "exceeds the limit of 32 sprites" },
    ]);
  });

  it("accepts a sprite file of 1.5 MB and rejects one byte more", () => {
    const limit = 1_572_864;
    const json = JSON.stringify(FISH);
    const padded = (size: number) => json + " ".repeat(size - json.length);
    expect(readPackage(zip({ "sprites/fish.json": padded(limit) })).ok).toBe(true);
    expect(rejection({ "sprites/fish.json": padded(limit + 1) })).toEqual([
      { file: "sprites/fish.json", message: "is larger than the 1.5 MB limit" },
    ]);
  });

  it("caps the sprite errors at 20", () => {
    const files = Object.fromEntries(
      Array.from({ length: 32 }, (_, i) => [`sprites/s${i}.json`, "{"]),
    );
    expect(rejection(files)).toHaveLength(20);
  });

  it("keeps sprites through read, write and read", () => {
    const written = writePackage(basePackage([sprite("shark"), sprite("fish")]));
    assert(written.ok, "the package should be written");
    const first = readPackage(written.value);
    assert(first.ok, "the written package should be read");
    expect(first.value.sprites?.map((s) => s.name)).toEqual(["fish", "shark"]);

    const rewritten = writePackage(first.value);
    assert(rewritten.ok, "the package should be written again");
    const second = readPackage(rewritten.value);
    assert(second.ok, "the rewritten package should be read");
    expect(second.value.sprites).toEqual(first.value.sprites);
  });

  it("stores each sprite in its canonical form", () => {
    const fish = sprite("fish");
    const written = writePackage(basePackage([fish]));
    assert(written.ok, "the package should be written");
    const stored = JSON.stringify(encodeSprite(fish), null, 2);
    const file = unzipSync(written.value)["sprites/fish.json"];
    assert(file, "sprites/fish.json should be in the zip");
    expect(new TextDecoder().decode(file)).toBe(stored);
  });

  it("refuses to write bad names, duplicates and too many sprites", () => {
    const bad = { ...sprite("fish"), name: "Bad Name" };
    const rejectionOf = (sprites: Sprite[]) => {
      const result = writePackage(basePackage(sprites));
      assert(!result.ok, "expected the write to fail");
      return result.error;
    };
    expect(rejectionOf([bad])[0]?.file).toBe("sprites/Bad Name.json");
    expect(rejectionOf([sprite("fish"), sprite("fish")])).toEqual([
      { file: "sprites/fish.json", message: "appears more than once" },
    ]);
    const many = Array.from({ length: 33 }, (_, i) => sprite(`s${i}`));
    expect(rejectionOf(many)).toEqual([{ file: null, message: "has more than 32 sprites" }]);
  });
});
