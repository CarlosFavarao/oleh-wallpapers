import { assert, describe, expect, it } from "vitest";
import {
  cellAt,
  createReadyInstance,
  DEFAULT_BG,
  DEFAULT_FG,
  drawnOutcome,
  evaluateSource,
  frameRequest,
  newBuffers,
  rowsOf,
} from "./instance-test-helpers";
import type { GridApi, WallpaperContext } from "./wallpaper-types";

type FrameBody = (grid: GridApi, ctx: WallpaperContext, state: unknown) => void;

function gridInstance(body: FrameBody, options?: { cols?: number; rows?: number }) {
  return createReadyInstance(
    { frame: (ctx: WallpaperContext, state: unknown, grid: GridApi) => body(grid, ctx, state) },
    options,
  );
}

function drawOnce(body: FrameBody, cols = 4, rows = 3) {
  const buffers = newBuffers(cols, rows);
  const result = gridInstance(body, { cols, rows }).drawFrame(frameRequest(buffers));
  return { buffers, result };
}

describe("grid mode: frame", () => {
  it("calls frame once per frame with ctx, state and grid", () => {
    const calls: unknown[][] = [];
    const instance = createReadyInstance({
      setup: () => ({ marker: 1 }),
      frame: (...args: unknown[]) => calls.push(args),
    });
    instance.drawFrame(frameRequest(newBuffers()));
    expect(calls).toHaveLength(1);
    const [ctx, state, grid] = calls[0] ?? [];
    expect(ctx).toMatchObject({ cols: 4, rows: 3, frame: 0 });
    expect(state).toEqual({ marker: 1 });
    expect(grid).toHaveProperty("set");
  });

  it("starts every frame from spaces with the default colors, without keep", () => {
    const instance = gridInstance((grid, ctx) => {
      if (ctx.frame === 0) grid.fill("#", 0x111111, 0x222222);
    });
    const buffers = newBuffers();
    instance.drawFrame(frameRequest(buffers));
    expect(cellAt(buffers, 2, 1)).toEqual({ char: "#", fg: 0x111111, bg: 0x222222 });
    instance.drawFrame(frameRequest(buffers));
    expect(cellAt(buffers, 2, 1)).toEqual({ char: " ", fg: DEFAULT_FG, bg: DEFAULT_BG });
  });
});

describe("grid mode: set and get", () => {
  it("writes a cell with default colors, or the given ones as number or hex", () => {
    const { buffers, result } = drawOnce((grid) => {
      grid.set(0, 0, "a");
      grid.set(1, 0, "b", 0x123456, "#abc");
      grid.set(2, 0, "c", undefined, 0x010203);
    });
    drawnOutcome(result);
    expect(cellAt(buffers, 0, 0)).toEqual({ char: "a", fg: DEFAULT_FG, bg: DEFAULT_BG });
    expect(cellAt(buffers, 1, 0)).toEqual({ char: "b", fg: 0x123456, bg: 0xaabbcc });
    expect(cellAt(buffers, 2, 0)).toEqual({ char: "c", fg: DEFAULT_FG, bg: 0x010203 });
  });

  it("truncates coordinates toward zero", () => {
    const { buffers } = drawOnce((grid) => {
      grid.set(1.9, 1.9, "a");
      grid.set(-0.5, 0.2, "b");
    });
    expect(cellAt(buffers, 1, 1).char).toBe("a");
    expect(cellAt(buffers, 0, 0).char).toBe("b");
  });

  it("ignores coordinates outside the grid, including NaN and Infinity", () => {
    const { buffers, result } = drawOnce((grid) => {
      grid.set(-1, 0, "x");
      grid.set(4, 0, "x");
      grid.set(0, -1, "x");
      grid.set(0, 3, "x");
      grid.set(Number.NaN, 0, "x");
      grid.set(0, Number.NaN, "x");
      grid.set(Number.POSITIVE_INFINITY, 0, "x");
      grid.set(Number.NEGATIVE_INFINITY, 0, "x");
    });
    drawnOutcome(result);
    expect(rowsOf(buffers)).toEqual(["    ", "    ", "    "]);
  });

  it("uses the first code point and a space for the empty string", () => {
    const { buffers } = drawOnce((grid) => {
      grid.set(0, 0, "\u{1F600}x");
      grid.set(1, 0, "");
    });
    expect(buffers.chars[0]).toBe(0x1f600);
    expect(buffers.chars[1]).toBe(0x20);
  });

  it("masks numeric colors to 24 bits", () => {
    const { buffers } = drawOnce((grid) => grid.set(0, 0, "a", 0xff123456, -1));
    expect(cellAt(buffers, 0, 0)).toMatchObject({ fg: 0x123456, bg: 0xffffff });
  });

  it("falls back to the default color and warns once for an invalid color string", () => {
    const instance = gridInstance((grid) => {
      grid.set(0, 0, "a", "nope");
      grid.set(1, 0, "b", "nope");
    });
    const buffers = newBuffers();
    const result = instance.drawFrame(frameRequest(buffers));
    expect(cellAt(buffers, 0, 0).fg).toBe(DEFAULT_FG);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain('"nope"');
  });

  it("gets the cell as { char, fg, bg }, or null outside the grid", () => {
    let seen: unknown[] = [];
    drawOnce((grid) => {
      grid.set(1, 1, "q", 0x0000ff, 0x00ff00);
      seen = [
        grid.get(1, 1),
        grid.get(1.7, 1.2),
        grid.get(0, 0),
        grid.get(-1, 0),
        grid.get(4, 0),
        grid.get(0, 3),
        grid.get(Number.NaN, 0),
      ];
    });
    expect(seen).toEqual([
      { char: "q", fg: 0x0000ff, bg: 0x00ff00 },
      { char: "q", fg: 0x0000ff, bg: 0x00ff00 },
      { char: " ", fg: DEFAULT_FG, bg: DEFAULT_BG },
      null,
      null,
      null,
      null,
    ]);
  });

  it("gets ? for a code point the user wrote that is not valid", () => {
    let seen: unknown[] = [];
    drawOnce((grid) => {
      grid.chars[0] = 0x110000;
      grid.chars[1] = 0xd800;
      grid.chars[2] = 0xffffffff;
      grid.chars[3] = 0x1f600;
      seen = [0, 1, 2, 3].map((x) => grid.get(x, 0)?.char);
    });
    expect(seen).toEqual(["?", "?", "?", "\u{1F600}"]);
  });

  it("fails the frame when char is not a string", () => {
    const { result } = drawOnce((grid) => grid.set(0, 0, 5 as unknown as string));
    assert(result.outcome.kind === "frame-failed");
    expect(result.outcome.error.message).toContain("char must be a string, got number");
  });
});

describe("grid mode: text", () => {
  it("writes a string horizontally from (x, y) with the given colors", () => {
    const { buffers } = drawOnce((grid) => grid.text(1, 2, "ab", 0x111111, "#222"));
    expect(rowsOf(buffers)[2]).toBe(" ab ");
    expect(cellAt(buffers, 2, 2)).toEqual({ char: "b", fg: 0x111111, bg: 0x222222 });
  });

  it("cuts at the right edge", () => {
    const { buffers } = drawOnce((grid) => grid.text(2, 0, "abcdef"));
    expect(rowsOf(buffers)[0]).toBe("  ab");
  });

  it("cuts at the left edge, keeping the visible part", () => {
    const { buffers } = drawOnce((grid) => grid.text(-2, 0, "abcdef"));
    expect(rowsOf(buffers)[0]).toBe("cdef");
  });

  it("ignores rows outside the grid and NaN coordinates", () => {
    const { buffers } = drawOnce((grid) => {
      grid.text(0, -1, "no");
      grid.text(0, 3, "no");
      grid.text(0, Number.NaN, "no");
      grid.text(Number.NaN, 0, "no");
      grid.text(Number.POSITIVE_INFINITY, 0, "no");
    });
    expect(rowsOf(buffers)).toEqual(["    ", "    ", "    "]);
  });

  it("advances by code point, so an astral character takes one cell", () => {
    const { buffers } = drawOnce((grid) => grid.text(0, 0, "a\u{1F600}b"));
    expect(Array.from(buffers.chars.slice(0, 4))).toEqual([0x61, 0x1f600, 0x62, 0x20]);
  });

  it("truncates the start coordinates", () => {
    const { buffers } = drawOnce((grid) => grid.text(0.9, 1.9, "z"));
    expect(cellAt(buffers, 0, 1).char).toBe("z");
  });

  it("does nothing for an empty string and fails for a non-string", () => {
    const { buffers, result } = drawOnce((grid) => grid.text(0, 0, ""));
    drawnOutcome(result);
    expect(rowsOf(buffers)[0]).toBe("    ");
    const failed = drawOnce((grid) => grid.text(0, 0, 5 as unknown as string));
    assert(failed.result.outcome.kind === "frame-failed");
    expect(failed.result.outcome.error.message).toContain("text must be a string");
  });
});

describe("grid mode: fill, chars, fg and bg", () => {
  it("fills the whole grid", () => {
    const { buffers } = drawOnce((grid) => grid.fill("=", 0x0000ff));
    expect(rowsOf(buffers)).toEqual(["====", "====", "===="]);
    expect(cellAt(buffers, 3, 2)).toEqual({ char: "=", fg: 0x0000ff, bg: DEFAULT_BG });
  });

  it("exposes arrays of cols * rows indexed by y * cols + x that write straight to the output", () => {
    let lengths: number[] = [];
    const { buffers } = drawOnce((grid) => {
      lengths = [grid.chars.length, grid.fg.length, grid.bg.length];
      grid.chars[2 * 4 + 1] = 0x41;
      grid.fg[2 * 4 + 1] = 0x00ff00;
      grid.bg[2 * 4 + 1] = 0xff0000;
    });
    expect(lengths).toEqual([12, 12, 12]);
    expect(cellAt(buffers, 1, 2)).toEqual({ char: "A", fg: 0x00ff00, bg: 0xff0000 });
  });

  it("exposes the cleared grid on arrival", () => {
    let first: number[] = [];
    drawOnce((grid) => {
      first = [grid.chars[0] ?? -1, grid.fg[0] ?? -1, grid.bg[0] ?? -1];
    });
    expect(first).toEqual([0x20, DEFAULT_FG, DEFAULT_BG]);
  });
});

describe("grid mode: keep", () => {
  function createMarker(keepAlways = false): FrameBody {
    let drawn = false;
    return (grid) => {
      if (keepAlways) grid.keep();
      if (drawn) return;
      drawn = true;
      grid.set(0, 0, "a", 0x111111, 0x222222);
      grid.keep();
    };
  }

  it("keeps the grid for the next frame, even in a buffer the Host swapped", () => {
    const instance = gridInstance(createMarker());
    const first = newBuffers();
    const second = newBuffers();
    second.chars.fill(0x7a);
    instance.drawFrame(frameRequest(first));
    instance.drawFrame(frameRequest(second));
    expect(cellAt(second, 0, 0)).toEqual({ char: "a", fg: 0x111111, bg: 0x222222 });
    expect(cellAt(second, 1, 0).char).toBe(" ");
  });

  it("clears again once a frame does not call keep", () => {
    const instance = gridInstance(createMarker());
    const buffers = newBuffers();
    instance.drawFrame(frameRequest(buffers));
    instance.drawFrame(frameRequest(newBuffers()));
    const third = newBuffers();
    instance.drawFrame(frameRequest(third));
    expect(rowsOf(third)).toEqual(["    ", "    ", "    "]);
  });

  it("keeps a copy, so later writes to the old buffer do not change it", () => {
    const instance = gridInstance(createMarker());
    const first = newBuffers();
    instance.drawFrame(frameRequest(first));
    first.chars.fill(0x78);
    const second = newBuffers();
    instance.drawFrame(frameRequest(second));
    expect(rowsOf(second)[0]).toBe("a   ");
  });

  it("does not change the kept copy when a frame fails", () => {
    const instance = gridInstance((grid, ctx) => {
      if (ctx.frame === 1) {
        grid.set(1, 0, "z");
        throw new Error("mid-frame");
      }
      if (ctx.frame === 0) grid.set(0, 0, "a");
      grid.keep();
    });
    const outcomes = [0, 1, 2].map(() => {
      const buffers = newBuffers();
      const result = instance.drawFrame(frameRequest(buffers));
      return { kind: result.outcome.kind, row: rowsOf(buffers)[0] };
    });
    expect(outcomes).toEqual([
      { kind: "drawn", row: "a   " },
      { kind: "frame-failed", row: "az  " },
      { kind: "drawn", row: "a   " },
    ]);
  });

  it("discards the kept grid when the size changes", () => {
    const instance = gridInstance(createMarker(true));
    instance.drawFrame(frameRequest(newBuffers()));
    const resized = newBuffers(5, 2);
    instance.drawFrame(frameRequest(resized));
    expect(rowsOf(resized)).toEqual(["     ", "     "]);
  });

  it.each([["a restart", { restart: true }]])(
    "discards the kept grid on %s",
    (_name, overrides) => {
      const instance = gridInstance(createMarker(true));
      instance.drawFrame(frameRequest(newBuffers()));
      const after = newBuffers();
      instance.drawFrame(frameRequest(after, overrides));
      expect(rowsOf(after)[0]).toBe("    ");
    },
  );

  it("discards the kept grid when the size changes and comes back to the same size", () => {
    const instance = gridInstance(createMarker(true));
    instance.drawFrame(frameRequest(newBuffers()));
    instance.drawFrame(frameRequest(newBuffers(5, 2)));
    const back = newBuffers();
    instance.drawFrame(frameRequest(back));
    expect(rowsOf(back)[0]).toBe("    ");
  });
});

describe("grid mode: user surface", () => {
  it("calls frame without a receiver", () => {
    const receivers: unknown[] = [];
    const instance = createReadyInstance({
      frame(this: unknown) {
        receivers.push(this);
      },
    });
    instance.drawFrame(frameRequest(newBuffers()));
    expect(receivers).toEqual([undefined]);
  });

  it("exposes only what the spec lists on grid", () => {
    let names: string[] = [];
    drawOnce((grid) => {
      names = [];
      for (
        let object: object | null = grid;
        object !== null;
        object = Object.getPrototypeOf(object)
      ) {
        if (object === Object.prototype) break;
        names.push(...Object.getOwnPropertyNames(object));
      }
    });
    expect(names.filter((name) => name !== "constructor").sort()).toEqual(
      ["bg", "chars", "fg", "fill", "get", "keep", "set", "sprite", "text"].sort(),
    );
  });
});

describe("grid mode: errors", () => {
  it("reports the message and the line of a throw inside frame", () => {
    const instance = createReadyInstance(
      evaluateSource(`
exports.frame = function (ctx, state, grid) {
  grid.set(0, 0, "a");
  throw new RangeError("grid exploded");
};`),
    );
    const result = instance.drawFrame(frameRequest(newBuffers()));
    expect(result.outcome).toEqual({
      kind: "frame-failed",
      error: { message: "RangeError: grid exploded", line: 4 },
    });
  });

  it("points at the user line when grid.set receives a bad color type", () => {
    const instance = createReadyInstance(
      evaluateSource(`
exports.frame = function (ctx, state, grid) {
  grid.set(0, 0, "a", {});
};`),
    );
    const result = instance.drawFrame(frameRequest(newBuffers()));
    assert(result.outcome.kind === "frame-failed");
    expect(result.outcome.error.message).toContain("Color must be a number");
    expect(result.outcome.error.line).toBe(3);
  });
});

describe("rain from the spec", () => {
  const source = `
const TRAIL = 8;
exports.setup = function (ctx) {
  return {
    heads: Array.from({ length: ctx.cols }, () => ctx.random() * ctx.rows),
    speeds: Array.from({ length: ctx.cols }, () => 10 + ctx.random() * 20),
  };
};
exports.frame = function (ctx, state, grid) {
  const r = (ctx.params.tint >> 16) & 255;
  const g = (ctx.params.tint >> 8) & 255;
  const b = ctx.params.tint & 255;
  for (let x = 0; x < ctx.cols; x++) {
    state.heads[x] += state.speeds[x] * ctx.params.speed * ctx.dt;
    if (state.heads[x] - TRAIL > ctx.rows) state.heads[x] = 0;
    const head = Math.floor(state.heads[x]);
    for (let i = 0; i < TRAIL; i++) {
      const fade = 1 - i / TRAIL;
      grid.set(x, head - i, i === 0 ? "│" : "╎", ctx.rgb(r * fade, g * fade, b * fade));
    }
  }
};`;

  it("draws 60 frames without error and with more than one distinct character", () => {
    const params = { speed: 1, tint: 0x7fd4ff };
    const instance = createReadyInstance(evaluateSource(source), { cols: 40, rows: 12, params });
    const buffers = newBuffers(40, 12);
    for (let i = 0; i < 60; i++) {
      const result = instance.drawFrame(frameRequest(buffers, { elapsed: 1 / 30, params }));
      expect(result).toEqual({ outcome: { kind: "drawn" }, warnings: [] });
    }
    expect(new Set(buffers.chars).size).toBeGreaterThan(1);
  });
});
