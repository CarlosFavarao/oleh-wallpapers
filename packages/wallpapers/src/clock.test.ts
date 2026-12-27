import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { type ParamValues, parseManifest, resolveParams } from "@oleh-wallpapers/engine";
import { assert, describe, expect, test, vi } from "vitest";
import { readJson, SRC } from "./graph-test-helpers";

const FOLDER = join(SRC, "clock");
const FPS = 30;
const DENSE = new Set(Array.from("@%#*=", (char) => char.codePointAt(0)));

const parsed = parseManifest(readJson(join(FOLDER, "manifest.json")));
assert(parsed.ok, "manifest.json must parse");
const manifest = parsed.value;
const scene = await import(pathToFileURL(join(FOLDER, "main.js")).href);

type Size = { cols: number; rows: number };
type Grid = Size & {
  chars: Uint32Array;
  fg: Uint32Array;
  bg: Uint32Array;
};

function createGrid({ cols, rows }: Size): Grid {
  const chars = new Uint32Array(cols * rows).fill(32);
  const fg = new Uint32Array(cols * rows);
  const bg = new Uint32Array(cols * rows);
  return {
    cols,
    rows,
    chars,
    fg,
    bg,
  };
}

function run(size: Size, overrides: Partial<ParamValues>, seconds: number): Grid {
  const params = { ...resolveParams(manifest, {}), ...overrides };
  const context = (frame: number) => ({
    ...size,
    aspect: 0.5,
    time: frame / FPS,
    dt: 1 / FPS,
    frame,
    params,
    random: () => 0.5,
    sprites: {},
  });
  const state = scene.setup(context(0));
  const grid = createGrid(size);
  for (let frame = 0; frame <= seconds * FPS; frame++) {
    grid.chars.fill(32);
    scene.frame(context(frame), state, grid);
  }
  return grid;
}

function at(hours: number, minutes: number, seconds = 0): number {
  return new Date(2026, 0, 15, hours, minutes, seconds).getTime();
}

function litCells(grid: Grid): number {
  return grid.chars.filter((char) => DENSE.has(char)).length;
}

describe("readClock", () => {
  test.each([
    [at(0, 0), "00:00"],
    [at(12, 59), "12:59"],
    [at(23, 59), "23:59"],
    [at(23, 59, 59), "23:59"],
    [at(0, 0, 0) + 60_000, "00:01"],
  ])("reads %i in 24 hour mode as %s", (instant, text) => {
    expect(scene.readClock(instant, { hour24: true, seconds: false })).toEqual({
      text,
      period: "",
    });
  });

  test("shows seconds when asked", () => {
    expect(scene.readClock(at(7, 5, 9), { hour24: true, seconds: true }).text).toBe("07:05:09");
  });

  test.each([
    [at(0, 0), " 12:00", "AM"],
    [at(9, 5), " 9:05", "AM"],
    [at(12, 59), "12:59", "PM"],
    [at(13, 0), " 1:00", "PM"],
    [at(23, 59), "11:59", "PM"],
  ])("reads %i in 12 hour mode", (instant, text, period) => {
    const reading = scene.readClock(instant, { hour24: false, seconds: false });
    expect(reading.period).toBe(period);
    expect(reading.text.trim()).toBe(text.trim());
  });

  test("the minute rolls over on the sixtieth second", () => {
    const before = scene.readClock(at(10, 4, 59), { hour24: true, seconds: false });
    const after = scene.readClock(at(10, 4, 59) + 1000, { hour24: true, seconds: false });
    expect([before.text, after.text]).toEqual(["10:04", "10:05"]);
  });
});

describe("clock", { timeout: 20_000 }, () => {
  test("renders with a 10 px font, glow, 30 fps and a near-black background", () => {
    expect(manifest.render.fontSize).toBe(10);
    expect(manifest.render.fps).toBe(30);
    expect(manifest.render.glow).toBeGreaterThan(0);
    const background = Number.parseInt(manifest.render.background.slice(1), 16);
    expect(
      Math.max((background >> 16) & 255, (background >> 8) & 255, background & 255),
    ).toBeLessThan(16);
  });

  test("exposes five parameters", () => {
    expect(Object.keys(manifest.params).sort()).toEqual(
      ["backdrop", "blink", "color", "hour24", "seconds"].sort(),
    );
  });

  test.each([
    [20, 10],
    [21, 11],
    [37, 13],
    [80, 24],
    [192, 54],
    [400, 135],
  ])("frame fills a %ix%i grid with valid cells, with and without seconds", (cols, rows) => {
    for (const seconds of [false, true]) {
      const grid = run({ cols, rows }, { seconds, hour24: false }, 2);
      for (let i = 0; i < cols * rows; i++) {
        const char = grid.chars[i] ?? 0;
        expect(char >= 32 && char <= 0xffff && (char < 0xd800 || char > 0xdfff)).toBe(true);
        expect((grid.fg[i] ?? -1) <= 0xffffff && (grid.bg[i] ?? -1) <= 0xffffff).toBe(true);
      }
      expect(litCells(grid)).toBeGreaterThan(0);
    }
  });

  test("still draws digits when seconds do not fit and the field is off", () => {
    const grid = run({ cols: 21, rows: 11 }, { seconds: true, backdrop: 0 }, 1);
    expect(litCells(grid)).toBeGreaterThan(0);
  });

  test("writes nothing on a grid narrower than the digits", () => {
    const grid = run({ cols: 10, rows: 5 }, { backdrop: 0 }, 1);
    expect(grid.chars.filter((char) => char !== 32)).toHaveLength(0);
  });

  test("centers a one digit hour in 12 hour mode", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(at(9, 5));
      const size = { cols: 120, rows: 40 };
      const grid = run(size, { hour24: false, backdrop: 0, blink: false }, 1);
      let first = size.cols;
      let last = 0;
      grid.chars.forEach((char, index) => {
        if (char === 32) return;
        first = Math.min(first, index % size.cols);
        last = Math.max(last, index % size.cols);
      });
      expect(Math.abs((first + last) / 2 - size.cols / 2)).toBeLessThanOrEqual(2);
    } finally {
      vi.useRealTimers();
    }
  });

  test("keeps drawing after resize, from tiny to the largest grid", () => {
    const params = resolveParams(manifest, {});
    const context = (size: Size, frame: number) => ({
      ...size,
      aspect: 0.5,
      time: frame / FPS,
      dt: 1 / FPS,
      frame,
      params,
      random: () => 0.5,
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

  test("shows the time of the instant it runs at", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(at(10, 8));
      const eight = run({ cols: 120, rows: 40 }, { blink: false }, 1);
      vi.setSystemTime(at(10, 9));
      const nine = run({ cols: 120, rows: 40 }, { blink: false }, 1);
      expect(Array.from(eight.fg)).not.toEqual(Array.from(nine.fg));
      expect(litCells(eight)).not.toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  test("is deterministic for a fixed instant", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(at(21, 37));
      const first = run({ cols: 160, rows: 45 }, {}, 3);
      const second = run({ cols: 160, rows: 45 }, {}, 3);
      expect(Array.from(first.chars)).toEqual(Array.from(second.chars));
      expect(Array.from(first.fg)).toEqual(Array.from(second.fg));
      expect(Array.from(first.bg)).toEqual(Array.from(second.bg));
    } finally {
      vi.useRealTimers();
    }
  });

  test("a hidden dot field leaves only the digits", () => {
    const withField = run({ cols: 120, rows: 40 }, { backdrop: 1 }, 1);
    const withoutField = run({ cols: 120, rows: 40 }, { backdrop: 0 }, 1);
    const drawn = (grid: Grid) => grid.chars.filter((char) => char !== 32).length;
    expect(drawn(withField)).toBeGreaterThan(drawn(withoutField));
  });
});
