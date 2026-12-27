import { describe, expect, test } from "vitest";
import {
  BRAILLE,
  changedFraction,
  dotsIn,
  FPS,
  type Frame,
  isValidCell,
  litDots,
  loadWallpaper,
  luminance,
  resizeMidway,
  run,
  SIZES,
} from "./braille-test-helpers";

const flow = await loadWallpaper("flow-field");
const { manifest } = flow;
const SIZE = { cols: 160, rows: 54 };
const ROW_PAIRS = [0x09, 0x12, 0x24, 0xc0];
const COLUMNS = [0x47, 0xb8];
const BROKEN_COLUMNS = [0x87, 0x78];

function recoloredFraction(before: Frame, after: Frame): number {
  return before.fg.filter((color, i) => color !== after.fg[i]).length / before.fg.length;
}

function brightCells(frame: Frame, floor: number): Set<number> {
  const cells = new Set<number>();
  frame.fg.forEach((color, i) => {
    if (frame.chars[i] !== BRAILLE && luminance(color) > floor) cells.add(i);
  });
  return cells;
}

describe("flow field", { timeout: 30_000 }, () => {
  test("renders with an 8 px font, glow, 30 fps and a near-black background", () => {
    expect(manifest.render.fontSize).toBe(8);
    expect(manifest.render.fps).toBe(30);
    expect(manifest.render.glow).toBeGreaterThanOrEqual(0.3);
    expect(manifest.render.glow).toBeLessThanOrEqual(0.8);
    expect(luminance(Number.parseInt(manifest.render.background.slice(1), 16))).toBeLessThan(16);
  });

  test("exposes speed, drift, turbulence, density, trail and palette, and nothing else", () => {
    expect(Object.keys(manifest.params).sort()).toEqual(
      ["density", "drift", "palette", "speed", "trail", "turbulence"].sort(),
    );
  });

  test.each(SIZES)("fills a %ix%i grid with braille cells for six seconds", (cols, rows) => {
    const frame = run(
      flow,
      { cols, rows },
      { speed: 3, drift: 3, turbulence: 2, density: 2, trail: 1 },
      6,
    );
    for (let i = 0; i < cols * rows; i++) expect(isValidCell(frame, i)).toBe(true);
  });

  test("keeps drawing after resize, from tiny to the largest grid", () => {
    const frames = resizeMidway(flow, [
      { cols: 20, rows: 10 },
      { cols: 400, rows: 135 },
      { cols: 20, rows: 10 },
      { cols: 240, rows: 67 },
    ]);
    for (const frame of frames) {
      expect(frame.chars.every((_, i) => isValidCell(frame, i))).toBe(true);
    }
  });

  test("draws the same frames on every run", () => {
    const first = run(flow, SIZE, {}, 3);
    const second = run(flow, SIZE, {}, 3);
    expect(second.chars).toEqual(first.chars);
    expect(second.fg).toEqual(first.fg);
    expect(second.bg).toEqual(first.bg);
  });

  test("draws thin lines: few dots per cell and most of the screen dark", () => {
    const frame = run(flow, { cols: 240, rows: 67 }, {}, 4);
    const coverage = litDots(frame) / (frame.chars.length * 8);
    const inked = frame.chars.filter((char) => char !== BRAILLE);
    const thin = inked.filter((char) => dotsIn(char) <= 3);
    expect(coverage).toBeGreaterThan(0.03);
    expect(coverage).toBeLessThan(0.2);
    expect(thin.length / inked.length).toBeGreaterThan(0.8);
  });

  test("lines stay continuous: a lit cell almost always has a lit neighbour", () => {
    const frame = run(flow, { cols: 240, rows: 67 }, {}, 2);
    const { cols, rows, chars } = frame;
    let lit = 0;
    let lonely = 0;
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        if (chars[y * cols + x] === BRAILLE) continue;
        lit++;
        let neighbours = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if ((dx || dy) && chars[(y + dy) * cols + x + dx] !== BRAILLE) neighbours++;
          }
        }
        if (neighbours === 0) lonely++;
      }
    }
    expect(lonely / lit).toBeLessThan(0.01);
  });

  test("straight currents light whole dot rows, bottom row included", () => {
    const frame = run(flow, { cols: 120, rows: 40 }, { turbulence: 0 }, 1);
    const glyphs = new Set([...frame.chars].filter((char) => char !== BRAILLE));
    const rowsOnly = (bits: number) =>
      ROW_PAIRS.reduce((rest, pair) => ((rest & pair) === pair ? rest & ~pair : rest), bits);
    expect([...glyphs].map((char) => rowsOnly(char - BRAILLE))).toEqual([...glyphs].map(() => 0));
    expect([...glyphs].some((char) => ((char - BRAILLE) & 0xc0) === 0xc0)).toBe(true);
  });

  test("steep currents draw straight dot columns, bottom row included", () => {
    const counts = new Map<number, number>();
    for (const seconds of [1, 3, 5]) {
      for (const char of run(flow, SIZE, { turbulence: 2 }, seconds).chars) {
        counts.set(char - BRAILLE, (counts.get(char - BRAILLE) ?? 0) + 1);
      }
    }
    const count = (bits: readonly number[]) =>
      bits.reduce((sum, glyph) => sum + (counts.get(glyph) ?? 0), 0);
    expect(count(COLUMNS)).toBeGreaterThan(count(BROKEN_COLUMNS) * 2);
  });

  test.each([
    ["speed", recoloredFraction],
    ["drift", changedFraction],
  ])("a new %s carries on from the current picture instead of jumping", (param, changed) => {
    const before = run(flow, SIZE, {}, 2);
    const next = (FPS * 2 + 1) / FPS;
    const steady = changed(before, run(flow, SIZE, {}, next));
    const faster = changed(
      before,
      run(flow, SIZE, {}, next, { switchAt: { frame: FPS * 2 + 1, params: { [param]: 3 } } }),
    );
    expect(faster).toBeLessThan(steady * 3);
  });

  test("resizing to the same size keeps the picture going", () => {
    const plain = run(flow, SIZE, {}, 2);
    const resized = run(flow, SIZE, {}, 2, { resizeAt: FPS });
    expect(resized.chars).toEqual(plain.chars);
    expect(resized.fg).toEqual(plain.fg);
  });

  test("sparks fade out where a current runs straight up or down", () => {
    let vertical = 0;
    let level = 0;
    for (const seconds of [1, 2, 3, 4, 5]) {
      const frame = run(flow, SIZE, { turbulence: 2 }, seconds);
      frame.chars.forEach((char, i) => {
        const shade = luminance(frame.fg[i] ?? 0);
        if (COLUMNS.includes(char - BRAILLE)) vertical = Math.max(vertical, shade);
        if (ROW_PAIRS.includes(char - BRAILLE)) level = Math.max(level, shade);
      });
    }
    expect(level).toBeGreaterThan(150);
    expect(vertical).toBeLessThan(level * 0.6);
  });

  test("sparks travel along the lines while the lines hold still at drift 0", () => {
    const start = run(flow, SIZE, { drift: 0 }, 2);
    const later = run(flow, SIZE, { drift: 0 }, 3);
    expect(later.chars).toEqual(start.chars);
    const before = brightCells(start, 180);
    const after = brightCells(later, 180);
    const kept = [...after].filter((i) => before.has(i)).length;
    expect(after.size).toBeGreaterThan(20);
    expect(kept / after.size).toBeLessThan(0.5);
  });

  test("speed 0 and drift 0 freeze the picture", () => {
    const start = run(flow, SIZE, { speed: 0, drift: 0 }, 0);
    const later = run(flow, SIZE, { speed: 0, drift: 0 }, 2);
    expect(later.chars).toEqual(start.chars);
    expect(later.fg).toEqual(start.fg);
  });

  test("a longer trail lights more of each line", () => {
    const bright = (trail: number) => brightCells(run(flow, SIZE, { trail }, 2), 100).size;
    expect(bright(1)).toBeGreaterThan(bright(0.2) * 1.5);
  });

  test("a higher density draws more lines", () => {
    const dots = (density: number) => litDots(run(flow, SIZE, { density }, 0));
    expect(dots(2)).toBeGreaterThan(dots(0.5) * 2.5);
  });
});
