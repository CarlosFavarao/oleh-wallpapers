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

const wallpaper = await loadGridScene(join(SRC, "starfield"));
const { manifest } = wallpaper;
const BACKGROUND = Number.parseInt(manifest.render.background.slice(1), 16);
const TRAIL_DOTS = ["˙", "·", "."];
const AT = "@".codePointAt(0);
const PLUS = "+".codePointAt(0);

function cellsOf(grid: Grid, glyph: string): number[] {
  const code = glyph.codePointAt(0);
  const cells: number[] = [];
  grid.chars.forEach((char, index) => {
    if (char === code) cells.push(index);
  });
  return cells;
}

function meanBrightness(grid: Grid, cells: number[]): number {
  return cells.reduce((sum, index) => sum + brightness(grid.fg[index] ?? 0), 0) / cells.length;
}

function ink(grid: Grid): number {
  return grid.chars.filter((char) => char !== 32).length;
}

describe("starfield", { timeout: 20_000 }, () => {
  test("renders with a 12 px font, glow, 30 fps and a near-black background", () => {
    expect(manifest.render.fontSize).toBe(12);
    expect(manifest.render.fps).toBe(30);
    expect(manifest.render.glow).toBeGreaterThan(0);
    expect(brightness(BACKGROUND)).toBeLessThan(10);
  });

  test("exposes speed, density, direction, roll, nebula and its color, and nothing else", () => {
    expect(Object.keys(manifest.params).sort()).toEqual(
      ["density", "direction", "nebula", "roll", "speed", "tint"].sort(),
    );
  });

  test.each([
    [20, 10],
    [21, 11],
    [37, 13],
    [80, 24],
    [240, 67],
    [273, 77],
    [400, 135],
    [409, 116],
  ])("frame fills a %ix%i grid with valid cells in both directions", (cols, rows) => {
    for (const direction of ["forward", "backward"]) {
      const grid = runScene(
        wallpaper,
        { cols, rows },
        { direction, speed: 3, density: 1, roll: -1 },
        4,
      );
      expectValidCells(grid);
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

  test("a few near stars show as bright @ glyphs in every frame", () => {
    let fewest = Number.POSITIVE_INFINITY;
    runScene(wallpaper, { cols: 273, rows: 77 }, {}, 6, (grid, time) => {
      if (time >= 2) fewest = Math.min(fewest, count(grid, "@"));
    });
    expect(fewest).toBeGreaterThanOrEqual(1);
  });

  test("stars grow from faint dots to bright glyphs as they come closer", () => {
    const grid = runScene(wallpaper, { cols: 273, rows: 77 }, { nebula: false }, 4);
    const ramp = [".", "+", "*", "@"].map((glyph) => cellsOf(grid, glyph));
    for (const cells of ramp) expect(cells.length).toBeGreaterThan(0);
    const [far, mid, close, nearest] = ramp.map((cells) => meanBrightness(grid, cells));
    expect(mid).toBeGreaterThan(far ?? 0);
    expect(close).toBeGreaterThan(mid ?? 0);
    expect(nearest).toBeGreaterThan(close ?? 0);
    expect(ramp[0]?.length).toBeGreaterThan((ramp[3]?.length ?? 0) * 10);
  });

  test("near stars stream past while far ones barely move", () => {
    const size = { cols: 273, rows: 77 };
    let previous: Uint32Array | undefined;
    let farKept = 0;
    let farSeen = 0;
    let nearKept = 0;
    let nearSeen = 0;
    runScene(wallpaper, size, { roll: 0, nebula: false }, 4, (grid, time) => {
      if (previous && time >= 2) {
        previous.forEach((char, index) => {
          if (char === AT) {
            nearSeen++;
            if (grid.chars[index] === AT) nearKept++;
          }
        });
      }
      if (time >= 2) {
        for (const index of cellsOf(grid, "·")) {
          if (brightness(grid.fg[index] ?? 0) > 60) continue;
          farSeen++;
          if (previous?.[index] === grid.chars[index]) farKept++;
        }
      }
      previous = grid.chars.slice();
    });
    expect(nearSeen).toBeGreaterThan(20);
    expect(nearKept / nearSeen).toBeLessThan(0.5);
    expect(farKept / farSeen).toBeGreaterThan(0.6);
  });

  test("trails run along the radial line toward the center, in dots at three heights", () => {
    const size = { cols: 273, rows: 77 };
    const centerX = size.cols / 2;
    const centerY = size.rows / 2;
    let towardCenter = 0;
    let awayFromCenter = 0;
    const grid = runScene(
      wallpaper,
      size,
      { speed: 2, roll: 0, nebula: false },
      3,
      (frame, time) => {
        if (time < 2) return;
        const isDot = (x: number, y: number) =>
          TRAIL_DOTS.includes(
            String.fromCodePoint(frame.chars[Math.floor(y) * size.cols + Math.floor(x)] ?? 32),
          );
        for (const head of cellsOf(frame, "@")) {
          const x = (head % size.cols) + 0.5;
          const y = Math.floor(head / size.cols) + 0.5;
          const dx = centerX - x;
          const dy = centerY - y;
          const reach = 1.5 / Math.max(Math.abs(dx), Math.abs(dy));
          if (isDot(x + dx * reach, y + dy * reach)) towardCenter++;
          if (isDot(x - dx * reach, y - dy * reach)) awayFromCenter++;
        }
      },
    );
    for (const glyph of TRAIL_DOTS) expect(count(grid, glyph)).toBeGreaterThan(50);
    expect(count(grid, "─") + count(grid, "│")).toBe(0);
    expect(towardCenter).toBeGreaterThan(20);
    expect(towardCenter).toBeGreaterThan(awayFromCenter * 3);
  });

  test("density sets how many stars there are", () => {
    const size = { cols: 240, rows: 67 };
    const sparse = ink(runScene(wallpaper, size, { density: 0.1, nebula: false }, 2));
    const dense = ink(runScene(wallpaper, size, { density: 1, nebula: false }, 2));
    expect(dense).toBeGreaterThan(sparse * 3);
  });

  test("with no speed and no roll the field holds still", () => {
    const frames: Uint32Array[] = [];
    runScene(wallpaper, { cols: 160, rows: 54 }, { speed: 0, roll: 0 }, 2, (grid, time) => {
      if (time === 1 || time === 2) frames.push(grid.chars.slice());
    });
    expect(frames).toHaveLength(2);
    expect(frames[1]).toEqual(frames[0]);
  });

  test("the first frame is as full as the ones after it", () => {
    const inks: number[] = [];
    runScene(wallpaper, { cols: 273, rows: 77 }, { nebula: false }, 4, (grid, time) => {
      if (time === 0 || time >= 2) inks.push(ink(grid));
    });
    const [first = 0, ...later] = inks;
    const settled = later.reduce((sum, value) => sum + value, 0) / later.length;
    expect(first).toBeGreaterThan(settled * 0.8);
  });

  test("roll turns the stars around the center, each way by its sign", () => {
    const size = { cols: 160, rows: 54 };
    const still = { speed: 0, nebula: false };
    const plusAt = (roll: number) => {
      const frames: Uint32Array[] = [];
      runScene(wallpaper, size, { ...still, roll }, 2, (grid, time) => {
        if (time === 1 || time === 2)
          frames.push(grid.chars.map((char) => (char === PLUS ? 1 : 0)));
      });
      return frames;
    };
    const [before, after] = plusAt(1);
    const [, otherWay] = plusAt(-1);
    const moved = (a?: Uint32Array, b?: Uint32Array) =>
      a?.reduce((sum, value, index) => sum + (value !== b?.[index] ? 1 : 0), 0) ?? 0;
    expect(moved(before, after)).toBeGreaterThan(20);
    expect(moved(after, otherWay)).toBeGreaterThan(20);
  });

  test("the nebula takes its color from the tint", () => {
    const size = { cols: 160, rows: 54 };
    const tone = (tint: number) => {
      const { bg } = runScene(wallpaper, size, { tint }, 1);
      let red = 0;
      let blue = 0;
      for (const color of bg) {
        red += (color >> 16) & 255;
        blue += color & 255;
      }
      return { red, blue };
    };
    const red = tone(0xff2000);
    const blue = tone(0x0020ff);
    expect(red.red).toBeGreaterThan(red.blue);
    expect(blue.blue).toBeGreaterThan(blue.red);
  });

  test("flying backward, new near stars come in from the edges", () => {
    const size = { cols: 273, rows: 77 };
    let edge = 0;
    let middle = 0;
    runScene(wallpaper, size, { direction: "backward", speed: 3 }, 6, (grid, time) => {
      if (time < 4) return;
      for (const index of cellsOf(grid, "@")) {
        const x = Math.abs((index % size.cols) + 0.5 - size.cols / 2) / (size.cols / 2);
        const y = Math.abs(Math.floor(index / size.cols) + 0.5 - size.rows / 2) / (size.rows / 2);
        if (Math.max(x, y) > 0.7) edge++;
        else middle++;
      }
    });
    expect(edge).toBeGreaterThan(100);
    expect(edge).toBeGreaterThan(middle * 0.7);
  });

  test("flying backward keeps the field full", () => {
    const size = { cols: 240, rows: 67 };
    const forward = ink(runScene(wallpaper, size, { direction: "forward", speed: 3 }, 12));
    const backward = ink(runScene(wallpaper, size, { direction: "backward", speed: 3 }, 12));
    expect(backward).toBeGreaterThan(forward * 0.4);
  });

  test("turning the nebula off leaves a plain black sky behind the stars", () => {
    const size = { cols: 160, rows: 54 };
    const plain = (nebula: boolean) =>
      runScene(wallpaper, size, { nebula }, 1).bg.filter((color) => color === BACKGROUND).length;
    expect(plain(false)).toBeGreaterThan(size.cols * size.rows * 0.95);
    expect(plain(true)).toBeLessThan(size.cols * size.rows * 0.1);
  });
});
