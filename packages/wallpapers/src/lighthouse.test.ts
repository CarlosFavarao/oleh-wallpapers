import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { type ParamValues, parseManifest, resolveParams } from "@oleh-wallpapers/engine";
import { assert, describe, expect, test } from "vitest";
import { readJson, SRC } from "./graph-test-helpers";

const FOLDER = join(SRC, "lighthouse");
const FPS = 30;
const UPPER_HALF = 0x2580;
const BOLT_CHARS = new Set([0x2502, 0x2571, 0x2572]);

const parsed = parseManifest(readJson(join(FOLDER, "manifest.json")));
assert(parsed.ok, "manifest.json must parse");
const manifest = parsed.value;
const scene = await import(pathToFileURL(join(FOLDER, "main.js")).href);

type Size = { cols: number; rows: number };
type Grid = Size & { chars: Uint32Array; fg: Uint32Array; bg: Uint32Array };

function createRandom() {
  let seed = 0x9e3779b9;
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createGrid({ cols, rows }: Size): Grid {
  const size = cols * rows;
  return {
    cols,
    rows,
    chars: new Uint32Array(size),
    fg: new Uint32Array(size),
    bg: new Uint32Array(size),
  };
}

function run(
  size: Size,
  overrides: Partial<ParamValues>,
  seconds: number,
  onFrame?: (grid: Grid, time: number) => void,
) {
  const params = { ...resolveParams(manifest, {}), ...overrides };
  const random = createRandom();
  const context = (frame: number) => ({
    ...size,
    aspect: 0.5,
    time: frame / FPS,
    dt: frame === 0 ? 0 : 1 / FPS,
    frame,
    params,
    random,
    sprites: {},
  });
  const state = scene.setup(context(0));
  const grid = createGrid(size);
  for (let frame = 0; frame <= seconds * FPS; frame++) {
    grid.chars.fill(32);
    scene.frame(context(frame), state, grid);
    onFrame?.(grid, frame / FPS);
  }
  return grid;
}

function skyBrightness(grid: Grid): number {
  const skyRows = Math.floor(grid.rows * 0.5);
  let sum = 0;
  for (let i = 0; i < skyRows * grid.cols; i++) {
    const color = grid.bg[i] ?? 0;
    sum += ((color >> 16) & 255) + ((color >> 8) & 255) + (color & 255);
  }
  return sum / (skyRows * grid.cols * 3);
}

describe("lighthouse", { timeout: 20_000 }, () => {
  test("renders with an 8 px font, glow, 30 fps and a near-black background", () => {
    expect(manifest.render.fontSize).toBe(8);
    expect(manifest.render.fps).toBe(30);
    expect(manifest.render.glow).toBeGreaterThanOrEqual(0.4);
    expect(manifest.render.glow).toBeLessThanOrEqual(0.8);
    const background = Number.parseInt(manifest.render.background.slice(1), 16);
    expect(
      Math.max((background >> 16) & 255, (background >> 8) & 255, background & 255),
    ).toBeLessThan(16);
  });

  test("exposes wind, rain, lightning, beam color, beam speed and moon, and nothing else", () => {
    expect(Object.keys(manifest.params).sort()).toEqual(
      ["beamColor", "beamSpeed", "lightning", "moon", "rain", "wind"].sort(),
    );
  });

  test.each([
    [20, 10],
    [21, 11],
    [37, 13],
    [80, 24],
    [240, 67],
    [400, 135],
  ])("frame fills a %ix%i grid with valid cells for six seconds", (cols, rows) => {
    const grid = run({ cols, rows }, { lightning: 3, wind: 3, rain: 1 }, 6);
    for (let i = 0; i < cols * rows; i++) {
      const char = grid.chars[i] ?? 0;
      expect(char >= 32 && char <= 0xffff && (char < 0xd800 || char > 0xdfff)).toBe(true);
      expect(Number.isInteger(grid.fg[i]) && (grid.fg[i] ?? -1) <= 0xffffff).toBe(true);
      expect(Number.isInteger(grid.bg[i]) && (grid.bg[i] ?? -1) <= 0xffffff).toBe(true);
    }
  });

  test("keeps drawing after resize, from tiny to the largest grid", () => {
    const params = resolveParams(manifest, {});
    const random = createRandom();
    const context = (size: Size, frame: number) => ({
      ...size,
      aspect: 0.5,
      time: frame / FPS,
      dt: 1 / FPS,
      frame,
      params,
      random,
      sprites: {},
    });
    let state = scene.setup(context({ cols: 20, rows: 10 }, 0));
    for (const [frame, size] of [
      { cols: 400, rows: 135 },
      { cols: 20, rows: 10 },
      { cols: 240, rows: 67 },
    ].entries()) {
      state = scene.resize(context(size, frame), state);
      expect(() => scene.frame(context(size, frame), state, createGrid(size))).not.toThrow();
    }
  });

  test("lightning lights up the sky within 20 seconds, and never when it is off", () => {
    const sharpestJump = (lightning: number) => {
      let previous = Number.POSITIVE_INFINITY;
      let jump = 0;
      run({ cols: 120, rows: 40 }, { lightning, rain: 0 }, 20.5, (grid) => {
        const level = skyBrightness(grid);
        jump = Math.max(jump, level / previous);
        previous = level;
      });
      return jump;
    };
    expect(sharpestJump(1)).toBeGreaterThan(1.12);
    expect(sharpestJump(0)).toBeLessThan(1.04);
  });

  test("the moon parameter hides the moon disc", () => {
    const moonCells = (moon: boolean) => {
      const grid = run({ cols: 160, rows: 54 }, { moon, rain: 0, lightning: 0 }, 0);
      let count = 0;
      for (let y = 0; y < grid.rows * 0.3; y++) {
        for (let x = 0; x < grid.cols * 0.4; x++) {
          if (grid.chars[y * grid.cols + x] === UPPER_HALF) count++;
        }
      }
      return count;
    };
    expect(moonCells(true)).toBeGreaterThan(10);
    expect(moonCells(false)).toBe(0);
  });

  test("shades the tower, the roofs and the rock with glyphs that follow the shape", () => {
    const grid = run({ cols: 240, rows: 67 }, { moon: false, rain: 0, lightning: 0 }, 0);
    const count = (glyph: string) => {
      const code = glyph.codePointAt(0);
      return grid.chars.filter((char) => char === code).length;
    };
    expect(count("(")).toBeGreaterThan(10);
    expect(count(")")).toBeGreaterThan(10);
    expect(count("/") + count("\\")).toBeGreaterThan(40);
  });
  test("lightning never strikes through the moon", () => {
    const size = { cols: 120, rows: 40 };
    const disc = new Set<number>();
    run(size, { moon: true, rain: 0, lightning: 0 }, 0).chars.forEach((char, i) => {
      if (char === UPPER_HALF) disc.add(i);
    });
    expect(disc.size).toBeGreaterThan(10);
    let hits = 0;
    run(size, { moon: true, rain: 0, lightning: 3 }, 120, (grid) => {
      for (const i of disc) if (BOLT_CHARS.has(grid.chars[i] ?? 0)) hits++;
    });
    expect(hits).toBe(0);
  });
});
