import { describe, expect, test } from "vitest";
import {
  BRAILLE,
  changedFraction,
  dotsIn,
  FPS,
  isValidCell,
  litDots,
  loadWallpaper,
  luminance,
  resizeMidway,
  run,
  SIZES,
} from "./braille-test-helpers";

const plasma = await loadWallpaper("braille-plasma");
const { manifest } = plasma;
const SIZE = { cols: 120, rows: 40 };
const LOWEST_THRESHOLD_DOTS = 0x01 | 0x04 | 0x10 | 0x80;

function average(colors: Uint32Array, channel: number): number {
  let sum = 0;
  for (const color of colors) sum += (color >> (16 - channel * 8)) & 255;
  return sum / colors.length;
}

describe("braille plasma", { timeout: 30_000 }, () => {
  test("renders with an 8 px font, glow, 30 fps and a near-black background", () => {
    expect(manifest.render.fontSize).toBe(8);
    expect(manifest.render.fps).toBe(30);
    expect(manifest.render.glow).toBeGreaterThanOrEqual(0.3);
    expect(manifest.render.glow).toBeLessThanOrEqual(0.8);
    expect(luminance(Number.parseInt(manifest.render.background.slice(1), 16))).toBeLessThan(16);
  });

  test("exposes speed, scale, palette, contrast and backdrop, and nothing else", () => {
    expect(Object.keys(manifest.params).sort()).toEqual(
      ["backdrop", "contrast", "palette", "scale", "speed"].sort(),
    );
  });

  test.each(SIZES)("fills a %ix%i grid with braille cells for six seconds", (cols, rows) => {
    const frame = run(plasma, { cols, rows }, { speed: 3, scale: 0.4, contrast: 3 }, 6);
    for (let i = 0; i < cols * rows; i++) expect(isValidCell(frame, i)).toBe(true);
  });

  test("keeps drawing after resize, from tiny to the largest grid", () => {
    const frames = resizeMidway(plasma, [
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
    const first = run(plasma, SIZE, {}, 3);
    const second = run(plasma, SIZE, {}, 3);
    expect(second.chars).toEqual(first.chars);
    expect(second.fg).toEqual(first.fg);
    expect(second.bg).toEqual(first.bg);
  });

  test("shades with the dot density, from empty cells to dense ones", () => {
    const frame = run(plasma, { cols: 240, rows: 67 }, {}, 4);
    const glyphs = new Set(frame.chars);
    const coverage = litDots(frame) / (frame.chars.length * 8);
    expect(glyphs.size).toBeGreaterThan(10);
    expect(glyphs.has(BRAILLE)).toBe(true);
    expect([...glyphs].some((char) => char - BRAILLE >= 0xf0)).toBe(true);
    expect(coverage).toBeGreaterThan(0.15);
    expect(coverage).toBeLessThan(0.7);
  });

  test("sparse cells light the four dots with the lowest dither thresholds first", () => {
    const frame = run(plasma, { cols: 240, rows: 67 }, {}, 4);
    const sparse = frame.chars
      .filter((char) => dotsIn(char) >= 1 && dotsIn(char) <= 3)
      .map((char) => char - BRAILLE);
    const outside = sparse.filter((bits) => (bits & ~LOWEST_THRESHOLD_DOTS) !== 0);
    const seen = sparse.reduce((all, bits) => all | bits, 0);
    expect(sparse.length).toBeGreaterThan(500);
    expect(outside.length / sparse.length).toBeLessThan(0.01);
    expect(seen & LOWEST_THRESHOLD_DOTS).toBe(LOWEST_THRESHOLD_DOTS);
  });

  test("dense cells are brighter than sparse ones", () => {
    const frame = run(plasma, { cols: 240, rows: 67 }, {}, 4);
    const brightness = (dense: boolean) => {
      let sum = 0;
      let count = 0;
      frame.chars.forEach((char, i) => {
        const dots = dotsIn(char);
        if (dense ? dots >= 6 : dots <= 1) {
          sum += luminance(frame.fg[i] ?? 0);
          count++;
        }
      });
      return sum / count;
    };
    expect(brightness(true)).toBeGreaterThan(brightness(false) * 1.5);
  });

  test("moves over time and holds still at speed 0", () => {
    const changed = (speed: number) =>
      changedFraction(run(plasma, SIZE, { speed }, 0), run(plasma, SIZE, { speed }, 2));
    expect(changed(1)).toBeGreaterThan(0.2);
    expect(changed(0)).toBe(0);
  });

  test("a new speed carries on from the current picture instead of jumping", () => {
    const before = run(plasma, SIZE, {}, 2);
    const next = (FPS * 2 + 1) / FPS;
    const steady = changedFraction(before, run(plasma, SIZE, {}, next));
    const faster = changedFraction(
      before,
      run(plasma, SIZE, {}, next, { switchAt: { frame: FPS * 2 + 1, params: { speed: 3 } } }),
    );
    expect(faster).toBeLessThan(steady * 3);
  });

  test("resizing to the same size keeps the picture going", () => {
    const plain = run(plasma, SIZE, {}, 2);
    const resized = run(plasma, SIZE, {}, 2, { resizeAt: FPS });
    expect(resized.chars).toEqual(plain.chars);
    expect(resized.fg).toEqual(plain.fg);
  });

  test("low contrast dithers soft edges into cells of three to five dots", () => {
    const frame = run(plasma, { cols: 240, rows: 67 }, { contrast: 0.3 }, 4);
    const middle = frame.chars.filter((char) => dotsIn(char) >= 3 && dotsIn(char) <= 5).length;
    expect(middle / frame.chars.length).toBeGreaterThan(0.12);
  });

  test("the palette sets the hue: ember is warm, lagoon is cool", () => {
    const ember = run(plasma, SIZE, { palette: "ember" }, 1).fg;
    const lagoon = run(plasma, SIZE, { palette: "lagoon" }, 1).fg;
    expect(average(ember, 0)).toBeGreaterThan(average(ember, 2) * 1.5);
    expect(average(lagoon, 2)).toBeGreaterThan(average(lagoon, 0) * 1.5);
  });

  test("backdrop 0 leaves the space between the dots black", () => {
    const dark = run(plasma, SIZE, { backdrop: 0 }, 1).bg;
    const lit = run(plasma, SIZE, { backdrop: 1 }, 1).bg;
    expect(Math.max(...dark)).toBe(0);
    expect(average(lit, 0) + average(lit, 1) + average(lit, 2)).toBeGreaterThan(30);
  });

  test("every palette option paints its own colors", () => {
    const palette = manifest.params.palette;
    expect(palette?.type).toBe("select");
    const options = palette?.type === "select" ? palette.options : [];
    const prints = options.map((option) => run(plasma, SIZE, { palette: option }, 0).fg.join());
    expect(new Set(prints).size).toBe(options.length);
  });
});
