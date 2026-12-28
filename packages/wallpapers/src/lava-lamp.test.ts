import { join } from "node:path";
import { type ParamValues, resolveParams } from "@oleh-wallpapers/engine";
import { describe, expect, test } from "vitest";
import { SRC } from "./graph-test-helpers";
import {
  brightness,
  count,
  createGrid,
  createRandom,
  expectValidCells,
  FPS,
  type Grid,
  loadGridScene,
  resizeAcross,
  runScene,
  type Size,
} from "./grid-scene-test-helpers";

const wallpaper = await loadGridScene(join(SRC, "lava-lamp"));
const { manifest, scene } = wallpaper;
const SIZE = { cols: 160, rows: 54 };
const TRACKED = { waxColor: 0xff0000, liquidColor: 0x0000ff, window: false };
const CASCADIA_CHECKED = new Set(
  Array.from(" .,:;-_~=≈+*x%#@/\\!|·°▀▄▌▐▏▕│─═▪", (char) => char.codePointAt(0)),
);

function channelsOf(color: number): [number, number, number] {
  return [(color >> 16) & 255, (color >> 8) & 255, color & 255];
}

type Glass = { top: number; bottom: number; left: number; right: number };

function isLiquid(color: number): boolean {
  const [r, g, b] = channelsOf(color);
  return b > 40 && b > r * 1.4 && b > g * 1.4;
}

function glassOf(grid: Grid): Glass {
  const glass = { top: grid.rows, bottom: -1, left: grid.cols, right: -1 };
  grid.bg.forEach((color, index) => {
    if (isLiquid(color)) {
      const x = index % grid.cols;
      const y = Math.floor(index / grid.cols);
      glass.top = Math.min(glass.top, y);
      glass.bottom = Math.max(glass.bottom, y);
      glass.left = Math.min(glass.left, x);
      glass.right = Math.max(glass.right, x);
    }
  });
  return glass;
}

function waxCells(grid: Grid, glass: Glass): number[] {
  const cells: number[] = [];
  for (let y = glass.top; y <= glass.bottom; y++) {
    for (let x = glass.left; x <= glass.right; x++) {
      const index = y * grid.cols + x;
      const [r, g, b] = channelsOf(grid.bg[index] ?? 0);
      if (r > 40 && r > 2 * g && r > 2 * b) cells.push(index);
    }
  }
  return cells;
}

function heightOf(grid: Grid, glass: Glass, index: number): number {
  return (glass.bottom - Math.floor(index / grid.cols)) / (glass.bottom - glass.top);
}

function floatingWax(grid: Grid, glass: Glass): number[] {
  return waxCells(grid, glass).filter((index) => heightOf(grid, glass, index) > 0.2);
}

function centroid(grid: Grid, glass: Glass): number | null {
  const cells = floatingWax(grid, glass);
  if (cells.length === 0) return null;
  return cells.reduce((sum, index) => sum + heightOf(grid, glass, index), 0) / cells.length;
}

function contextFor(size: Size, params: ParamValues, random: () => number, frame: number) {
  return {
    ...size,
    aspect: 0.5,
    time: frame / FPS,
    dt: frame === 0 ? 0 : 1 / FPS,
    frame,
    params,
    random,
    sprites: {},
  };
}

function overlap(a: number[], b: number[]): number {
  const inA = new Set(a);
  const shared = b.filter((index) => inA.has(index)).length;
  return shared / (a.length + b.length - shared);
}

function travel(overrides: Partial<ParamValues>, seconds: number) {
  let glass: Glass | null = null;
  let previous: number | null = null;
  let up = 0;
  let down = 0;
  runScene(wallpaper, SIZE, { ...TRACKED, ...overrides }, seconds, (grid) => {
    glass ??= glassOf(grid);
    const level = centroid(grid, glass);
    if (level !== null && previous !== null) {
      if (level > previous) up += level - previous;
      else down += previous - level;
    }
    previous = level;
  });
  return { up, down };
}

function liquidCells(grid: Grid, glass: Glass, from: number, to: number): number[] {
  const cells: number[] = [];
  for (let y = glass.top; y <= glass.bottom; y++) {
    const height = (glass.bottom - y) / (glass.bottom - glass.top);
    if (height < from || height > to) continue;
    for (let x = glass.left; x <= glass.right; x++) {
      const index = y * grid.cols + x;
      if (isLiquid(grid.bg[index] ?? 0)) cells.push(index);
    }
  }
  return cells;
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

describe("lava lamp", { timeout: 60_000 }, () => {
  test("renders with an 8 px font, glow, 30 fps and a near-black background", () => {
    expect(manifest.render.fontSize).toBe(8);
    expect(manifest.render.fps).toBe(30);
    expect(manifest.render.glow).toBeGreaterThanOrEqual(0.3);
    expect(manifest.render.glow).toBeLessThanOrEqual(0.7);
    expect(brightness(Number.parseInt(manifest.render.background.slice(1), 16))).toBeLessThan(10);
  });

  test("exposes wax color, liquid color, speed, wax and window, and nothing else", () => {
    expect(Object.keys(manifest.params).sort()).toEqual(
      ["liquidColor", "speed", "wax", "waxColor", "window"].sort(),
    );
  });

  test.each([
    [20, 10],
    [21, 11],
    [37, 13],
    [80, 24],
    [240, 67],
    [400, 135],
    [409, 116],
  ])("frame fills a %ix%i grid with valid cells at both ends of every param", (cols, rows) => {
    for (const overrides of [
      { speed: 3, wax: 12, window: true },
      { speed: 0.2, wax: 3, window: false },
    ]) {
      expectValidCells(runScene(wallpaper, { cols, rows }, overrides, 3));
    }
  });

  test("keeps drawing after resize, from tiny to the largest grid", () => {
    resizeAcross(wallpaper, [
      { cols: 20, rows: 10 },
      { cols: 400, rows: 135 },
      { cols: 20, rows: 10 },
      { cols: 240, rows: 67 },
    ]);
  });

  test("draws the same frames on every run", () => {
    const first = runScene(wallpaper, SIZE, {}, 3);
    const second = runScene(wallpaper, SIZE, {}, 3);
    expect(second.chars).toEqual(first.chars);
    expect(second.fg).toEqual(first.fg);
    expect(second.bg).toEqual(first.bg);
  });

  test("uses only glyphs checked against Cascadia Mono", () => {
    const seen = new Set<number>();
    for (const overrides of [{}, { wax: 12, speed: 3 }, { window: false, wax: 3 }]) {
      runScene(wallpaper, { cols: 240, rows: 67 }, overrides, 8, (grid) => {
        for (const char of grid.chars) seen.add(char);
      });
    }
    expect([...seen].filter((char) => !CASCADIA_CHECKED.has(char))).toEqual([]);
  });

  test("the wax rises and sinks again, at the slowest and the fastest speed", () => {
    for (const [speed, seconds] of [
      [0.2, 240],
      [1, 60],
      [3, 30],
    ] as const) {
      const { up, down } = travel({ wax: 3, speed }, seconds);
      expect(up).toBeGreaterThan(0.8);
      expect(down).toBeGreaterThan(0.8);
    }
  });

  test("wax reaches the top of the glass and comes back to the bottom", () => {
    let glass: Glass | null = null;
    let highest = 0;
    let lowestTop = 1;
    runScene(wallpaper, SIZE, { ...TRACKED, wax: 3 }, 90, (grid) => {
      glass ??= glassOf(grid);
      const found = glass;
      const heights = floatingWax(grid, found).map((index) => heightOf(grid, found, index));
      const top = heights.length > 0 ? Math.max(...heights) : 0;
      highest = Math.max(highest, top);
      lowestTop = Math.min(lowestTop, top);
    });
    expect(highest).toBeGreaterThan(0.85);
    expect(lowestTop).toBeLessThan(0.6);
  });

  test("the first frame already shows the lamp running, with wax afloat and moving", () => {
    const params = { ...resolveParams(manifest, {}), ...TRACKED } as ParamValues;
    const state = scene.setup(contextFor(SIZE, params, createRandom(), 0)) as {
      blobs: { size: number; vy: number }[];
    };
    const moving = state.blobs.filter((blob) => blob.size > 0.5 && Math.abs(blob.vy) > 0.02);
    expect(moving.length).toBeGreaterThanOrEqual(2);
    const grid = runScene(wallpaper, SIZE, TRACKED, 0);
    expect(floatingWax(grid, glassOf(grid)).length).toBeGreaterThan(20);
  });

  test("a faster speed moves the wax further in the same time", () => {
    const distance = (speed: number) => {
      const { up, down } = travel({ wax: 3, speed }, 20);
      return up + down;
    };
    expect(distance(3)).toBeGreaterThan(distance(0.2) * 3);
  });

  test("changing the speed carries on from the same wax instead of jumping", () => {
    const params = { ...resolveParams(manifest, {}), ...TRACKED, speed: 0.2 } as ParamValues;
    const random = createRandom();
    const state = scene.setup(contextFor(SIZE, params, random, 0));
    const grid = createGrid(SIZE);
    const switchAt = 20 * FPS;
    let before: number[] = [];
    let after: number[] = [];
    let glass: Glass | null = null;
    for (let frame = 0; frame <= switchAt; frame++) {
      const live = frame === switchAt ? { ...params, speed: 3 } : params;
      scene.frame(contextFor(SIZE, live, random, frame), state, grid);
      glass ??= glassOf(grid);
      if (frame === switchAt - 1) before = waxCells(grid, glass);
      if (frame === switchAt) after = waxCells(grid, glass);
    }
    expect(before.length).toBeGreaterThan(20);
    expect(overlap(before, after)).toBeGreaterThan(0.75);
  });

  test("a resize to the same size leaves the next frame unchanged", () => {
    const params = resolveParams(manifest, {});
    const draw = (resizeAt: number | null) => {
      const random = createRandom();
      let state = scene.setup(contextFor(SIZE, params, random, 0));
      const grid = createGrid(SIZE);
      for (let frame = 0; frame <= 3 * FPS; frame++) {
        if (frame === resizeAt)
          state = scene.resize(contextFor(SIZE, params, random, frame), state);
        scene.frame(contextFor(SIZE, params, random, frame), state, grid);
      }
      return grid;
    };
    const plain = draw(null);
    const resized = draw(3 * FPS);
    expect(resized.chars).toEqual(plain.chars);
    expect(resized.bg).toEqual(plain.bg);
  });

  test("more wax fills more of the glass, without filling it", () => {
    const share = (wax: number) => {
      const grid = runScene(wallpaper, SIZE, { ...TRACKED, wax }, 12);
      const glass = glassOf(grid);
      const area = (glass.bottom - glass.top + 1) * (glass.right - glass.left + 1);
      return waxCells(grid, glass).length / area;
    };
    const little = share(3);
    const lots = share(12);
    expect(lots).toBeGreaterThan(little * 1.8);
    expect(lots).toBeLessThan(0.5);
  });

  test("adding wax grows the blobs and the pool smoothly instead of popping them in", () => {
    const size = { cols: 409, rows: 116 };
    const params = { ...resolveParams(manifest, {}), ...TRACKED, wax: 3 } as ParamValues;
    const random = createRandom();
    const state = scene.setup(contextFor(size, params, random, 0));
    const grid = createGrid(size);
    const switchAt = 10 * FPS;
    const counts: number[] = [];
    let glass: Glass | null = null;
    for (let frame = 0; frame <= switchAt + 10 * FPS; frame++) {
      const live = frame >= switchAt ? { ...params, wax: 12 } : params;
      scene.frame(contextFor(size, live, random, frame), state, grid);
      glass ??= glassOf(grid);
      if (frame >= switchAt - 1) counts.push(waxCells(grid, glass).length);
    }
    const before = counts[0] ?? 0;
    const growth = (counts.at(-1) ?? 0) - before;
    expect(growth).toBeGreaterThan(before * 0.5);
    expect((counts[1] ?? 0) - before).toBeLessThan(growth * 0.03);
  });

  test("the window shows a night sky with city lights, and turning it off leaves the wall", () => {
    const lights = (window: boolean) =>
      count(runScene(wallpaper, { cols: 240, rows: 67 }, { window }, 2), "▪");
    expect(lights(true)).toBeGreaterThan(10);
    expect(lights(false)).toBe(0);
  });

  test("the lamp washes the wall in the colors of the wax and the liquid", () => {
    const wallTone = (color: number) => {
      const grid = runScene(wallpaper, SIZE, { waxColor: color, liquidColor: color }, 1);
      let red = 0;
      let blue = 0;
      for (let y = 2; y < SIZE.rows * 0.4; y++) {
        for (let x = Math.floor(SIZE.cols * 0.75); x < SIZE.cols * 0.85; x++) {
          const [r, , b] = channelsOf(grid.bg[y * SIZE.cols + x] ?? 0);
          red += r;
          blue += b;
        }
      }
      return { red, blue };
    };
    const warm = wallTone(0xff2000);
    const cold = wallTone(0x0020ff);
    expect(warm.red).toBeGreaterThan(warm.blue * 1.5);
    expect(cold.blue).toBeGreaterThan(cold.red * 1.5);
  });

  test("the liquid takes its color from the liquid color", () => {
    const grid = runScene(wallpaper, SIZE, TRACKED, 1);
    const glass = glassOf(grid);
    expect(glass.bottom - glass.top).toBeGreaterThan(SIZE.rows * 0.4);
    const green = runScene(wallpaper, SIZE, { ...TRACKED, liquidColor: 0x00ff00 }, 1);
    expect(glassOf(green).bottom).toBe(-1);
  });

  test("the liquid is brighter and warmer by the bulb than at the top", () => {
    const grid = runScene(wallpaper, SIZE, { ...TRACKED, wax: 3 }, 2);
    const glass = glassOf(grid);
    const tone = (cells: number[]) => {
      const colors = cells.map((index) => channelsOf(grid.bg[index] ?? 0));
      return {
        light: mean(colors.map(([r, g, b]) => r + g + b)),
        warmth: mean(colors.map(([r]) => r)) / mean(colors.map(([, , b]) => b)),
      };
    };
    const bottom = tone(liquidCells(grid, glass, 0.05, 0.3));
    const top = tone(liquidCells(grid, glass, 0.75, 1));
    expect(bottom.light).toBeGreaterThan(top.light * 2.2);
    expect(bottom.warmth).toBeGreaterThan(top.warmth * 1.25);
  });

  test("the wax glows from its core and darkens toward its rim", () => {
    const grid = runScene(wallpaper, { cols: 409, rows: 116 }, TRACKED, 12);
    const glass = glassOf(grid);
    const wax = new Set(waxCells(grid, glass));
    const isWax = (x: number, y: number) => wax.has(y * grid.cols + x);
    const core: number[] = [];
    const rim: number[] = [];
    for (const index of wax) {
      const x = index % grid.cols;
      const y = Math.floor(index / grid.cols);
      const [r] = channelsOf(grid.bg[index] ?? 0);
      const near = [isWax(x - 1, y), isWax(x + 1, y), isWax(x, y - 1), isWax(x, y + 1)];
      if (near.some((inside) => !inside)) rim.push(r);
      else if (isWax(x - 2, y) && isWax(x + 2, y) && isWax(x, y - 2) && isWax(x, y + 2))
        core.push(r);
    }
    expect(core.length).toBeGreaterThan(80);
    expect(mean(core)).toBeGreaterThan(mean(rim) * 1.3);
  });

  test("the glass reflection is a soft band, not a bright line", () => {
    for (const size of [
      { cols: 409, rows: 116 },
      { cols: 240, rows: 67 },
    ]) {
      const glass = glassOf(runScene(wallpaper, size, { ...TRACKED, wax: 3 }, 0));
      const grid = runScene(wallpaper, size, { ...TRACKED, window: true, wax: 3 }, 1);
      let worst = 0;
      for (let y = glass.top; y <= glass.bottom; y++) {
        const height = heightOf(grid, glass, y * grid.cols);
        if (height < 0.3 || height > 0.9) continue;
        const levels: number[] = [];
        for (let x = glass.left; x <= glass.right; x++) {
          const color = grid.bg[y * grid.cols + x] ?? 0;
          if (isLiquid(color)) levels.push(brightness(color));
        }
        levels.sort((a, b) => a - b);
        if (levels.length < 5) continue;
        const median = levels[Math.floor(levels.length / 2)] ?? 1;
        worst = Math.max(worst, (levels.at(-1) ?? 0) / median);
      }
      expect(worst).toBeGreaterThan(1);
      expect(worst).toBeLessThan(2.2);
    }
  });

  test("the bulb lights the pool and the collar orange, without burning to white", () => {
    const grid = runScene(wallpaper, { cols: 409, rows: 116 }, { window: false }, 3);
    const glass = glassOf(grid);
    let whitest = 0;
    for (let y = glass.bottom - 4; y <= glass.bottom + 30; y++) {
      for (let x = glass.left; x <= glass.right; x++) {
        for (const color of [grid.fg[y * grid.cols + x] ?? 0, grid.bg[y * grid.cols + x] ?? 0]) {
          whitest = Math.max(whitest, Math.min(...channelsOf(color)));
        }
      }
    }
    expect(whitest).toBeLessThan(180);
  });
});
