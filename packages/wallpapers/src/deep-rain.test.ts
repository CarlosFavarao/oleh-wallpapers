import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { SRC } from "./graph-test-helpers";
import {
  brightness,
  count,
  expectValidCells,
  type Grid,
  loadGridScene,
  resizeAcross,
  runScene,
} from "./grid-scene-test-helpers";

const wallpaper = await loadGridScene(join(SRC, "deep-rain"));
const { manifest } = wallpaper;

const FAR_DROP = "'".codePointAt(0);
const NEAR_DROP = "┃".codePointAt(0);
const MID_DROP = "╎".codePointAt(0);
const CLOSE_DROP = "│".codePointAt(0);
const FULL_HD = { cols: 409, rows: 116 };

function maskOf(grid: Grid, code: number | undefined, rowLimit = grid.rows): Uint8Array {
  const mask = new Uint8Array(grid.cols * grid.rows);
  for (let i = 0; i < grid.cols * rowLimit; i++) mask[i] = grid.chars[i] === code ? 1 : 0;
  return mask;
}

function fallPerFrame(overrides: Record<string, unknown>, code: number | undefined, sky = false) {
  const votes = new Array<number>(16).fill(0);
  let previous: Uint8Array | undefined;
  runScene(wallpaper, FULL_HD, { wind: 0, city: false, ...overrides }, 2, (grid, time) => {
    const mask = maskOf(grid, code, sky ? Math.floor(grid.rows * 0.5) : grid.rows);
    if (previous && time >= 1) {
      for (let shift = 0; shift < votes.length; shift++) {
        for (let i = 0; i + shift * grid.cols < mask.length; i++) {
          if (previous[i] && mask[i + shift * grid.cols]) votes[shift] = (votes[shift] ?? 0) + 1;
        }
      }
    }
    previous = mask;
  });
  return votes.indexOf(Math.max(...votes));
}

function lowestRow(code: number | undefined): number {
  let lowest = 0;
  runScene(wallpaper, FULL_HD, { rain: 1, wind: 0, city: false }, 3, (grid) => {
    grid.chars.forEach((char, index) => {
      if (char === code) lowest = Math.max(lowest, Math.floor(index / grid.cols));
    });
  });
  return lowest;
}

function cloudShift(wind: number): number {
  const size = { cols: 240, rows: 67 };
  const frames: Grid[] = [];
  runScene(wallpaper, size, { rain: 0, wind, fog: 1, city: false }, 2, (grid, time) => {
    if (time === 1 || time === 1.5) frames.push({ ...grid, bg: grid.bg.slice() });
  });
  const [before, after] = frames;
  let best = 0;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (let shift = -12; shift <= 12; shift++) {
    let score = 0;
    for (let y = 0; y < Math.floor(size.rows * 0.15); y++) {
      for (let x = 12; x < size.cols - 12; x++) {
        const a = brightness(before?.bg[y * size.cols + x] ?? 0);
        const b = brightness(after?.bg[y * size.cols + x + shift] ?? 0);
        score -= (a - b) ** 2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = shift;
    }
  }
  return best;
}

function meanBrightness(grid: Grid, code: number | undefined, rowLimit: number): number {
  let sum = 0;
  let found = 0;
  for (let i = 0; i < grid.cols * rowLimit; i++) {
    if (grid.chars[i] !== code) continue;
    sum += brightness(grid.fg[i] ?? 0);
    found++;
  }
  expect(found).toBeGreaterThan(0);
  return sum / found;
}

function skyCount(grid: Grid, codes: readonly (number | undefined)[]): number {
  let found = 0;
  for (let i = 0; i < grid.cols * Math.floor(grid.rows * 0.6); i++) {
    if (codes.includes(grid.chars[i])) found++;
  }
  return found;
}

function groundTone(grid: Grid): { red: number; blue: number } {
  let red = 0;
  let blue = 0;
  for (let i = Math.floor(grid.rows * 0.8) * grid.cols; i < grid.cols * grid.rows; i++) {
    const color = grid.bg[i] ?? 0;
    red += (color >> 16) & 255;
    blue += color & 255;
  }
  return { red, blue };
}

describe("deep-rain", { timeout: 20_000 }, () => {
  test("renders with an 8 px font, glow, 30 fps and a near-black background", () => {
    expect(manifest.name).toBe("Night Rain");
    expect(manifest.render.fontSize).toBe(8);
    expect(manifest.render.fps).toBe(30);
    expect(manifest.render.glow).toBeGreaterThan(0);
    expect(brightness(Number.parseInt(manifest.render.background.slice(1), 16))).toBeLessThan(10);
  });

  test("exposes rain, wind, speed, fog, lamp color and city, and nothing else", () => {
    expect(Object.keys(manifest.params).sort()).toEqual(
      ["city", "fog", "lampColor", "rain", "speed", "wind"].sort(),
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
  ])("frame fills a %ix%i grid with valid cells in heavy wind both ways", (cols, rows) => {
    for (const wind of [-1, 1]) {
      expectValidCells(runScene(wallpaper, { cols, rows }, { rain: 1, wind, fog: 1 }, 3));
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
    const size = { cols: 160, rows: 54 };
    const first = runScene(wallpaper, size, {}, 4);
    const second = runScene(wallpaper, size, {}, 4);
    expect(second.chars).toEqual(first.chars);
    expect(second.fg).toEqual(first.fg);
    expect(second.bg).toEqual(first.bg);
  });

  test("far drops are fine and dark, near drops thick and bright", () => {
    const grid = runScene(wallpaper, { cols: 240, rows: 67 }, { rain: 1 }, 3);
    const top = Math.floor(grid.rows * 0.25);
    expect(meanBrightness(grid, NEAR_DROP, top)).toBeGreaterThan(
      meanBrightness(grid, FAR_DROP, top) * 2,
    );
  });

  test("the rain parameter goes from no drops to a downpour", () => {
    const size = { cols: 240, rows: 67 };
    const drops = (rain: number) =>
      skyCount(runScene(wallpaper, size, { rain }, 2), [FAR_DROP, MID_DROP]);
    expect(drops(0)).toBe(0);
    expect(drops(1)).toBeGreaterThan(drops(0.3) * 2);
  });

  test("wind slants the rain toward the side it blows", () => {
    const size = { cols: 160, rows: 54 };
    const right = runScene(wallpaper, size, { rain: 1, wind: 1 }, 1);
    const left = runScene(wallpaper, size, { rain: 1, wind: -1 }, 1);
    expect(count(right, "\\")).toBeGreaterThan(20);
    expect(count(right, "/")).toBe(0);
    expect(count(left, "/")).toBeGreaterThan(20);
    expect(count(left, "\\")).toBe(0);
  });

  test("far drops fall slower than near ones", () => {
    const far = fallPerFrame({ rain: 1 }, FAR_DROP, true);
    const close = fallPerFrame({ rain: 1 }, CLOSE_DROP);
    expect(far).toBeGreaterThan(0);
    expect(close).toBeGreaterThan(far * 1.6);
  });

  test("each drop falls to the ground at its own depth", () => {
    const mid = lowestRow(MID_DROP);
    const close = lowestRow(CLOSE_DROP);
    expect(mid).toBeLessThan(close - 5);
    expect(close).toBeLessThan(FULL_HD.rows - 8);
  });

  test("the speed parameter sets how fast the rain falls", () => {
    const slow = fallPerFrame({ rain: 1, speed: 0.5 }, CLOSE_DROP);
    const fast = fallPerFrame({ rain: 1, speed: 2 }, CLOSE_DROP);
    expect(slow).toBeGreaterThan(0);
    expect(fast).toBeGreaterThan(slow * 2.5);
  });

  test("clouds drift with the wind", () => {
    expect(cloudShift(1)).toBeGreaterThan(0);
    expect(cloudShift(-1)).toBeLessThan(0);
  });

  test("drops that reach a puddle leave ripples", () => {
    let ripples = 0;
    runScene(wallpaper, { cols: 240, rows: 67 }, { rain: 1 }, 3, (grid) => {
      ripples += count(grid, "o") + count(grid, "(") + count(grid, ")");
    });
    expect(ripples).toBeGreaterThan(20);
  });

  test("the city parameter hides the lit windows", () => {
    const size = { cols: 240, rows: 67 };
    const windows = (city: boolean) => count(runScene(wallpaper, size, { city }, 0), "▀");
    expect(windows(true)).toBeGreaterThan(50);
    expect(windows(false)).toBeLessThan(10);
  });

  test("the lamp color lights the wet street", () => {
    const size = { cols: 160, rows: 54 };
    const red = groundTone(runScene(wallpaper, size, { lampColor: 0xff0000 }, 1));
    const blue = groundTone(runScene(wallpaper, size, { lampColor: 0x0000ff }, 1));
    expect(red.red).toBeGreaterThan(red.blue);
    expect(blue.blue).toBeGreaterThan(blue.red);
  });
});
