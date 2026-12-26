import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Sprite } from "@oleh-wallpapers/engine";
import { afterAll, describe, expect, test } from "vitest";
import { readJson, readSprites, SRC } from "./graph-test-helpers";

const FOLDER = join(SRC, "aquarium");
const SCRIPT = join(SRC, "..", "scripts", "draw-sprites.mjs");
const UPPER_HALF = 0x2580;
const LOWER_HALF = 0x2584;
const SPACE = 0x20;
const FISH = ["ember", "azure", "angel"];

const sprites = readSprites(FOLDER);
const byName = new Map(sprites.map((sprite) => [sprite.name, sprite]));
const scratch = mkdtempSync(join(tmpdir(), "oleh-draw-sprites-"));

afterAll(() => rmSync(scratch, { recursive: true, force: true }));

function fishSprite(name: string): Sprite {
  const sprite = byName.get(name);
  if (!sprite) throw new Error(`missing sprite ${name}`);
  return sprite;
}

function dominantColor(sprite: Sprite): number {
  const counts = new Map<number, number>();
  for (const color of sprite.fg) {
    if (color >= 0) counts.set(color, (counts.get(color) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? -1;
}

describe("aquarium sprites", () => {
  test("the committed sprite files are what the drawing script writes now", () => {
    const result = spawnSync(process.execPath, [SCRIPT, scratch], { encoding: "utf8" });
    expect(result.status, result.stderr).toBe(0);

    const drawn = join(scratch, "aquarium", "sprites");
    const committed = join(FOLDER, "sprites");
    expect(readdirSync(drawn).sort()).toEqual(readdirSync(committed).sort());
    for (const file of readdirSync(drawn)) {
      expect(readJson(join(committed, file)), file).toEqual(readJson(join(drawn, file)));
    }
  }, 30_000);

  test("stay within the package limit of 32 sprites", () => {
    expect(sprites.length).toBeGreaterThan(0);
    expect(sprites.length).toBeLessThanOrEqual(32);
  });

  test("draw three fish species, each mostly in its own color", () => {
    const colors = FISH.map((name) => dominantColor(fishSprite(name)));
    expect(new Set(colors).size).toBe(FISH.length);
  });

  test.each(FISH)("%s reads as colored glyphs, with half blocks only on the silhouette", (name) => {
    const sprite = fishSprite(name);
    const drawn = [...sprite.chars].filter((char) => char !== SPACE);
    const glyphs = drawn.filter((char) => char < 0x80);
    expect(glyphs.length / drawn.length).toBeGreaterThan(0.6);
    expect(new Set(sprite.fg).size).toBeGreaterThan(8);

    const transparentAt = (x: number, y: number) =>
      y < 0 || y >= sprite.height || sprite.bg[y * sprite.width + x] === -1;
    sprite.chars.forEach((char, index) => {
      const x = index % sprite.width;
      const y = Math.floor(index / sprite.width);
      if (char === UPPER_HALF) expect(transparentAt(x, y + 1), `${name} ${x},${y}`).toBe(true);
      if (char === LOWER_HALF) expect(transparentAt(x, y - 1), `${name} ${x},${y}`).toBe(true);
    });
  });

  test("the school is small fish written in colored text over the water", () => {
    const parts = sprites.filter((sprite) => sprite.name.startsWith("school-"));
    expect(parts.length).toBeGreaterThan(0);
    for (const part of parts) {
      expect([...part.bg].every((color) => color === -1)).toBe(true);
      const text = String.fromCodePoint(...part.chars);
      expect(text).toContain("><");
    }
  });

  test("include kelp, rocks and coral for the seabed", () => {
    const names = [...byName.keys()];
    expect(names.some((name) => name.startsWith("kelp-"))).toBe(true);
    expect(names.some((name) => name.startsWith("rock-"))).toBe(true);
    expect(names).toContain("coral");
  });
});
