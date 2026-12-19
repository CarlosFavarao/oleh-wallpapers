import { assert, describe, expect, it } from "vitest";
import {
  cellAt,
  createInstance,
  createReadyInstance,
  DEFAULT_BG,
  DEFAULT_FG,
  evaluateSource,
  frameRequest,
  newBuffers,
  rowsOf,
} from "./instance-test-helpers";
import type { CellInfo, WallpaperContext } from "./wallpaper-types";

describe("cell mode", () => {
  it("calls main once per cell, row by row, with x, y, u, v and index", () => {
    const seen: CellInfo[] = [];
    const instance = createReadyInstance({
      main: (cell: CellInfo) => {
        seen.push({ ...cell });
        return "x";
      },
    });
    instance.drawFrame(frameRequest(newBuffers(3, 2)));
    expect(seen).toEqual([
      { x: 0, y: 0, u: 0, v: 0, index: 0 },
      { x: 1, y: 0, u: 0.5, v: 0, index: 1 },
      { x: 2, y: 0, u: 1, v: 0, index: 2 },
      { x: 0, y: 1, u: 0, v: 1, index: 3 },
      { x: 1, y: 1, u: 0.5, v: 1, index: 4 },
      { x: 2, y: 1, u: 1, v: 1, index: 5 },
    ]);
  });

  it("reaches exactly 1 for u and v in the last column and row", () => {
    const last: number[] = [];
    const instance = createReadyInstance({
      main: (cell: CellInfo) => {
        if (cell.index === 6 * 7 - 1) last.push(cell.u, cell.v);
        return "x";
      },
    });
    instance.drawFrame(frameRequest(newBuffers(7, 6)));
    expect(last).toEqual([1, 1]);
  });

  it("gives u and v as 0 when there is one column or one row", () => {
    const seen: number[] = [];
    const instance = createReadyInstance({
      main: (cell: CellInfo) => {
        seen.push(cell.u, cell.v);
        return "x";
      },
    });
    instance.drawFrame(frameRequest(newBuffers(1, 1)));
    instance.drawFrame(frameRequest(newBuffers(1, 3)));
    instance.drawFrame(frameRequest(newBuffers(3, 1)));
    expect(seen.every((value) => Number.isFinite(value))).toBe(true);
    expect(seen.slice(0, 2)).toEqual([0, 0]);
  });

  it("reuses the same cell object in every call and every frame", () => {
    const objects = new Set<CellInfo>();
    const instance = createReadyInstance({
      main: (cell: CellInfo) => {
        objects.add(cell);
        return "x";
      },
    });
    instance.drawFrame(frameRequest(newBuffers()));
    instance.drawFrame(frameRequest(newBuffers()));
    expect(objects.size).toBe(1);
  });

  it("is not affected by a main that changes every field of the cell", () => {
    const seen: CellInfo[] = [];
    const instance = createReadyInstance({
      main: (cell: CellInfo) => {
        seen.push({ ...cell });
        cell.x = 99;
        cell.y = 99;
        cell.u = 99;
        cell.v = 99;
        cell.index = 99;
        return "x";
      },
    });
    instance.drawFrame(frameRequest(newBuffers(2, 2)));
    expect(seen).toEqual([
      { x: 0, y: 0, u: 0, v: 0, index: 0 },
      { x: 1, y: 0, u: 1, v: 0, index: 1 },
      { x: 0, y: 1, u: 0, v: 1, index: 2 },
      { x: 1, y: 1, u: 1, v: 1, index: 3 },
    ]);
  });

  it("draws a string as its first code point with the default colors", () => {
    const instance = createReadyInstance({ main: () => "ab" });
    const buffers = newBuffers();
    instance.drawFrame(frameRequest(buffers));
    expect(cellAt(buffers, 0, 0)).toEqual({ char: "a", fg: DEFAULT_FG, bg: DEFAULT_BG });
  });

  it("takes the first code point, not the first UTF-16 unit", () => {
    const instance = createReadyInstance({ main: () => "\u{1F600}x" });
    const buffers = newBuffers();
    instance.drawFrame(frameRequest(buffers));
    expect(buffers.chars[0]).toBe(0x1f600);
  });

  it("treats an empty string as a space", () => {
    const instance = createReadyInstance({ main: () => "" });
    const buffers = newBuffers();
    instance.drawFrame(frameRequest(buffers));
    expect(buffers.chars[0]).toBe(0x20);
  });

  it.each([null, undefined])("draws %s as a space with the default colors", (value) => {
    const instance = createReadyInstance({ main: () => value });
    const buffers = newBuffers();
    buffers.chars.fill(65);
    instance.drawFrame(frameRequest(buffers));
    expect(cellAt(buffers, 1, 1)).toEqual({ char: " ", fg: DEFAULT_FG, bg: DEFAULT_BG });
  });

  it("applies fg and bg from an object, as numbers or hex strings", () => {
    const instance = createReadyInstance({
      main: (cell: CellInfo) => {
        if (cell.index === 0) return { char: "a", fg: 0x112233, bg: "#445566" };
        if (cell.index === 1) return { char: "b", fg: "#abc" };
        if (cell.index === 2) return { char: "c", bg: 0x010203 };
        return { char: "d" };
      },
    });
    const buffers = newBuffers();
    const result = instance.drawFrame(frameRequest(buffers));
    expect(result.outcome).toEqual({ kind: "drawn" });
    expect(cellAt(buffers, 0, 0)).toEqual({ char: "a", fg: 0x112233, bg: 0x445566 });
    expect(cellAt(buffers, 1, 0)).toEqual({ char: "b", fg: 0xaabbcc, bg: DEFAULT_BG });
    expect(cellAt(buffers, 2, 0)).toEqual({ char: "c", fg: DEFAULT_FG, bg: 0x010203 });
    expect(cellAt(buffers, 3, 0)).toEqual({ char: "d", fg: DEFAULT_FG, bg: DEFAULT_BG });
  });

  it("takes the first code point of char in an object and treats empty char as space", () => {
    const instance = createReadyInstance({
      main: (cell: CellInfo) => ({ char: cell.index === 0 ? "" : "\u{1F600}!" }),
    });
    const buffers = newBuffers();
    instance.drawFrame(frameRequest(buffers));
    expect(buffers.chars[0]).toBe(0x20);
    expect(buffers.chars[1]).toBe(0x1f600);
  });

  it("masks numeric colors to 24 bits", () => {
    const instance = createReadyInstance({
      main: () => ({ char: "a", fg: 0xff123456, bg: -1 }),
    });
    const buffers = newBuffers();
    instance.drawFrame(frameRequest(buffers));
    expect(cellAt(buffers, 0, 0)).toMatchObject({ fg: 0x123456, bg: 0xffffff });
  });

  it.each([
    ["a number", 5, "got a number"],
    ["a boolean", true, "got a boolean"],
    ["an array", ["a"], "got an array"],
    ["an object without char", { fg: 1 }, "got an object without char"],
    ["an object with a non-string char", { char: 5 }, "got an object whose char is not a string"],
    ["a function", () => "a", "got a function"],
  ])("fails the frame when main returns %s, saying what is accepted", (_name, value, got) => {
    const instance = createReadyInstance({ main: () => value });
    const result = instance.drawFrame(frameRequest(newBuffers()));
    assert(result.outcome.kind === "frame-failed");
    expect(result.outcome.error.message).toContain(
      "main must return a string, an object { char, fg?, bg? }, null or undefined",
    );
    expect(result.outcome.error.message).toContain(got);
  });

  it("fails the frame when fg is neither a number nor a string", () => {
    const instance = createReadyInstance({ main: () => ({ char: "a", fg: {} }) });
    const result = instance.drawFrame(frameRequest(newBuffers()));
    assert(result.outcome.kind === "frame-failed");
    expect(result.outcome.error.message).toContain("Color must be a number");
  });

  it("uses the default color and warns once per invalid color string", () => {
    const instance = createReadyInstance({
      main: () => ({ char: "a", fg: "red", bg: "#12" }),
    });
    const buffers = newBuffers();
    const first = instance.drawFrame(frameRequest(buffers));
    expect(cellAt(buffers, 0, 0)).toMatchObject({ fg: DEFAULT_FG, bg: DEFAULT_BG });
    expect(first.warnings).toHaveLength(2);
    expect(first.warnings[0]).toContain('"red"');
    expect(first.warnings[1]).toContain('"#12"');
    expect(instance.drawFrame(frameRequest(buffers)).warnings).toEqual([]);
  });

  it("stops warning after 20 distinct invalid values per instance", () => {
    const instance = createReadyInstance({
      main: (cell: CellInfo) => ({ char: "a", fg: `bad${cell.index}` }),
    });
    const result = instance.drawFrame(frameRequest(newBuffers(10, 5)));
    expect(result.warnings).toHaveLength(20);
    expect(instance.drawFrame(frameRequest(newBuffers(10, 10))).warnings).toEqual([]);
  });
});

describe("ctx", () => {
  function captureContexts() {
    const contexts: WallpaperContext[] = [];
    const exports = {
      setup: (ctx: WallpaperContext) => {
        contexts.push(ctx);
        return { seed: ctx.random() };
      },
      main: (cell: CellInfo, ctx: WallpaperContext) => {
        if (cell.index === 0) contexts.push(ctx);
        return "x";
      },
    };
    return { contexts, exports };
  }

  it("is a new frozen object per frame, with frozen params and an empty input", () => {
    const { contexts, exports } = captureContexts();
    const instance = createReadyInstance(exports, { params: { speed: 2 } });
    const request = frameRequest(newBuffers(), { params: { speed: 3, tint: 0xff0000 } });
    instance.drawFrame(request);
    instance.drawFrame(request);
    const [, first, second] = contexts;
    assert(first && second);
    expect(first).not.toBe(second);
    expect(Object.isFrozen(first)).toBe(true);
    expect(Object.isFrozen(first.params)).toBe(true);
    expect(first.params).toEqual({ speed: 3, tint: 0xff0000 });
    expect(first.input).toEqual({});
    expect(Object.isFrozen(first.input)).toBe(true);
  });

  it("exposes cols, rows and aspect of the frame", () => {
    const { contexts, exports } = captureContexts();
    const instance = createReadyInstance(exports);
    instance.drawFrame(frameRequest(newBuffers(5, 2), { aspect: 0.55 }));
    expect(contexts[1]).toMatchObject({ cols: 5, rows: 2, aspect: 0.55 });
  });

  it("gives setup the shape, params and initial values", () => {
    const { contexts, exports } = captureContexts();
    createReadyInstance(exports, { cols: 7, rows: 2, params: { speed: 2 } });
    expect(contexts[0]).toMatchObject({
      cols: 7,
      rows: 2,
      aspect: 0.5,
      time: 0,
      dt: 0,
      frame: 0,
      params: { speed: 2 },
    });
  });

  it("provides rgb and hsl that round, clamp and turn NaN into 0", () => {
    const { contexts, exports } = captureContexts();
    const instance = createReadyInstance(exports);
    instance.drawFrame(frameRequest(newBuffers()));
    const ctx = contexts[1];
    assert(ctx);
    expect(ctx.rgb(12.6, 300, Number.NaN)).toBe(0x0dff00);
    expect(ctx.hsl(120, 1, 0.5)).toBe(0x00ff00);
  });

  it("repeats the random sequence after every setup", () => {
    const sequences: number[][] = [];
    const instance = createReadyInstance({
      setup: (ctx: WallpaperContext) => {
        sequences.push([ctx.random(), ctx.random(), ctx.random()]);
      },
      main: () => "x",
    });
    instance.drawFrame(frameRequest(newBuffers()));
    instance.drawFrame(frameRequest(newBuffers(), { restart: true }));
    expect(sequences).toHaveLength(2);
    expect(sequences[0]).toEqual(sequences[1]);
    expect(new Set(sequences[0]).size).toBe(3);
  });

  it("passes the state returned by setup to main, and undefined without setup", () => {
    const states: unknown[] = [];
    const record = (_cell: CellInfo, _ctx: WallpaperContext, state: unknown) => {
      states.push(state);
      return "x";
    };
    const state = { count: 1 };
    createReadyInstance({ setup: () => state, main: record }).drawFrame(
      frameRequest(newBuffers(1, 1)),
    );
    createReadyInstance({ main: record }).drawFrame(frameRequest(newBuffers(1, 1)));
    expect(states[0]).toBe(state);
    expect(states[1]).toBeUndefined();
  });
});

describe("ctx helpers", () => {
  function captureCtx() {
    const captured: WallpaperContext[] = [];
    const instance = createReadyInstance({
      main: (cell: CellInfo, ctx: WallpaperContext) => {
        if (cell.index === 0) captured.push(ctx);
        return "x";
      },
    });
    instance.drawFrame(frameRequest(newBuffers(1, 1)));
    const ctx = captured[0];
    assert(ctx);
    return ctx;
  }

  it("random returns values in [0, 1) and differs call to call", () => {
    const { random } = captureCtx();
    const values = Array.from({ length: 5000 }, () => random());
    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
    expect(new Set(values).size).toBeGreaterThan(4990);
  });

  it("random starts from the same sequence in every instance", () => {
    const first = Array.from({ length: 5 }, captureCtx().random);
    const second = Array.from({ length: 5 }, captureCtx().random);
    expect(first).toEqual(second);
  });

  it("rgb packs, rounds, clamps and turns NaN into 0", () => {
    const { rgb } = captureCtx();
    expect(rgb(0x12, 0x34, 0x56)).toBe(0x123456);
    expect(rgb(127.4, 127.6, 0.49)).toBe(0x7f8000);
    expect(rgb(-10, 300, Number.POSITIVE_INFINITY)).toBe(0x00ffff);
    expect(rgb(Number.NaN, 255, Number.NaN)).toBe(0x00ff00);
  });

  it.each([
    [0, 1, 0.5, 0xff0000],
    [120, 1, 0.5, 0x00ff00],
    [240, 1, 0.5, 0x0000ff],
    [60, 1, 0.5, 0xffff00],
    [0, 0, 1, 0xffffff],
    [0, 0, 0, 0x000000],
    [0, 0, 0.5, 0x808080],
    [480, 1, 0.5, 0x00ff00],
    [-120, 1, 0.5, 0x0000ff],
    [0, 5, 0.5, 0xff0000],
    [0, 1, 2, 0xffffff],
    [0, 1, -1, 0],
    [Number.NaN, 1, 0.5, 0xff0000],
    [0, Number.NaN, 0.5, 0x808080],
    [0, 1, Number.NaN, 0],
  ])("hsl(%d, %d, %d) is %i", (h, s, l, expected) => {
    expect(captureCtx().hsl(h, s, l)).toBe(expected);
  });
});

describe("user code isolation", () => {
  it("calls setup, resize and main without a receiver", () => {
    const receivers: unknown[] = [];
    const instance = createReadyInstance({
      setup(this: unknown) {
        receivers.push(this);
      },
      resize(this: unknown) {
        receivers.push(this);
      },
      main(this: unknown, cell: CellInfo) {
        if (cell.index === 0) receivers.push(this);
        return "x";
      },
    });
    instance.drawFrame(frameRequest(newBuffers(2, 2)));
    expect(receivers).toEqual([undefined, undefined, undefined]);
  });

  it("never throws when user code breaks Object.freeze", () => {
    const original = Object.freeze;
    try {
      const instance = createReadyInstance({
        main: () => {
          Object.freeze = () => {
            throw new Error("freeze is broken");
          };
          return "x";
        },
      });
      const buffers = newBuffers();
      expect(instance.drawFrame(frameRequest(buffers)).outcome).toEqual({ kind: "drawn" });
      const result = instance.drawFrame(frameRequest(buffers));
      assert(result.outcome.kind === "frame-failed");
      expect(result.outcome.error.message).toBe("freeze is broken");
      const created = createInstance({ main: () => "x" });
      assert(!created.ok);
      expect(created.error.message).toBe("freeze is broken");
    } finally {
      Object.freeze = original;
    }
  });
});

describe("lifecycle", () => {
  function lifecycleProbe() {
    const calls: string[] = [];
    return {
      calls,
      exports: {
        setup: (ctx: WallpaperContext) => {
          calls.push(`setup ${ctx.cols}x${ctx.rows}`);
          return { generation: calls.length };
        },
        resize: (ctx: WallpaperContext, state: unknown) => {
          calls.push(`resize ${ctx.cols}x${ctx.rows}`);
          return state;
        },
        main: () => "x",
      },
    };
  }

  it("runs setup when the instance is created, and not again on plain frames", () => {
    const { calls, exports } = lifecycleProbe();
    const instance = createReadyInstance(exports);
    instance.drawFrame(frameRequest(newBuffers()));
    instance.drawFrame(frameRequest(newBuffers()));
    expect(calls).toEqual(["setup 4x3"]);
  });

  it("runs setup again when restart is true", () => {
    const { calls, exports } = lifecycleProbe();
    const instance = createReadyInstance(exports);
    instance.drawFrame(frameRequest(newBuffers(), { restart: true }));
    expect(calls).toEqual(["setup 4x3", "setup 4x3"]);
  });

  it("runs resize, and not setup, when the buffers change size", () => {
    const { calls, exports } = lifecycleProbe();
    const instance = createReadyInstance(exports);
    instance.drawFrame(frameRequest(newBuffers(6, 2)));
    instance.drawFrame(frameRequest(newBuffers(6, 2)));
    expect(calls).toEqual(["setup 4x3", "resize 6x2"]);
  });

  it("runs setup when the size changes and there is no resize", () => {
    const { calls, exports } = lifecycleProbe();
    const instance = createReadyInstance({ setup: exports.setup, main: exports.main });
    instance.drawFrame(frameRequest(newBuffers(2, 2)));
    expect(calls).toEqual(["setup 4x3", "setup 2x2"]);
  });

  it("detects a change in rows alone", () => {
    const { calls, exports } = lifecycleProbe();
    const instance = createReadyInstance(exports);
    instance.drawFrame(frameRequest(newBuffers(4, 5)));
    expect(calls).toEqual(["setup 4x3", "resize 4x5"]);
  });

  it("runs only setup when restart and a size change happen together", () => {
    const { calls, exports } = lifecycleProbe();
    const instance = createReadyInstance(exports);
    instance.drawFrame(frameRequest(newBuffers(6, 2), { restart: true }));
    expect(calls).toEqual(["setup 4x3", "setup 6x2"]);
  });

  it("replaces the state with what resize returns", () => {
    const states: unknown[] = [];
    const instance = createReadyInstance({
      setup: () => "initial",
      resize: () => "resized",
      main: (cell: CellInfo, _ctx: WallpaperContext, state: unknown) => {
        if (cell.index === 0) states.push(state);
        return "x";
      },
    });
    instance.drawFrame(frameRequest(newBuffers()));
    instance.drawFrame(frameRequest(newBuffers(2, 1)));
    instance.drawFrame(frameRequest(newBuffers(2, 1)));
    expect(states).toEqual(["initial", "resized", "resized"]);
  });

  it("returns the setup error from creation, with message and line", () => {
    const result = createInstance(
      evaluateSource(`
exports.setup = function () {
  throw new Error("setup exploded");
};
exports.main = function () { return "x"; };`),
    );
    assert(!result.ok);
    expect(result.error).toEqual({ message: "setup exploded", line: 3 });
  });

  it("reports setup-failed when a later setup throws", () => {
    let calls = 0;
    const instance = createReadyInstance({
      setup: () => {
        if (++calls > 1) throw new Error("again");
      },
      main: () => "x",
    });
    const result = instance.drawFrame(frameRequest(newBuffers(), { restart: true }));
    expect(result.outcome).toEqual({
      kind: "setup-failed",
      error: { message: "again", line: null },
    });
  });

  it("reports setup-failed when resize throws", () => {
    const instance = createReadyInstance({
      resize: () => {
        throw new Error("resize broke");
      },
      main: () => "x",
    });
    const result = instance.drawFrame(frameRequest(newBuffers(9, 9)));
    assert(result.outcome.kind === "setup-failed");
    expect(result.outcome.error.message).toBe("resize broke");
  });
});

describe("time", () => {
  function recordTimes() {
    const times: { time: number; dt: number; frame: number }[] = [];
    const instance = createReadyInstance({
      main: (cell: CellInfo, ctx: WallpaperContext) => {
        if (cell.index === 0) times.push({ time: ctx.time, dt: ctx.dt, frame: ctx.frame });
        return "x";
      },
    });
    return { times, instance };
  }

  it("starts at time 0, dt 0 and frame 0 whatever the first elapsed is", () => {
    const { times, instance } = recordTimes();
    instance.drawFrame(frameRequest(newBuffers(), { elapsed: 5 }));
    expect(times).toEqual([{ time: 0, dt: 0, frame: 0 }]);
  });

  it("clamps dt to 0.1 and sums the whole elapsed into time", () => {
    const { times, instance } = recordTimes();
    const buffers = newBuffers();
    instance.drawFrame(frameRequest(buffers, { elapsed: 0 }));
    instance.drawFrame(frameRequest(buffers, { elapsed: 0.05 }));
    instance.drawFrame(frameRequest(buffers, { elapsed: 1.5 }));
    expect(times).toEqual([
      { time: 0, dt: 0, frame: 0 },
      { time: 0.05, dt: 0.05, frame: 1 },
      { time: 1.55, dt: 0.1, frame: 2 },
    ]);
  });

  it("resets time, dt and frame on restart", () => {
    const { times, instance } = recordTimes();
    instance.drawFrame(frameRequest(newBuffers(), { elapsed: 0 }));
    instance.drawFrame(frameRequest(newBuffers(), { elapsed: 1 }));
    instance.drawFrame(frameRequest(newBuffers(), { elapsed: 1, restart: true }));
    instance.drawFrame(frameRequest(newBuffers(), { elapsed: 0.5 }));
    expect(times.slice(2)).toEqual([
      { time: 0, dt: 0, frame: 0 },
      { time: 0.5, dt: 0.1, frame: 1 },
    ]);
  });

  it("does not reset time on resize, and also resets when resize falls back to setup", () => {
    const withResize = (hasResize: boolean) => {
      const times: number[] = [];
      const instance = createReadyInstance({
        ...(hasResize ? { resize: (_ctx: WallpaperContext, state: unknown) => state } : {}),
        main: (cell: CellInfo, ctx: WallpaperContext) => {
          if (cell.index === 0) times.push(ctx.time);
          return "x";
        },
      });
      instance.drawFrame(frameRequest(newBuffers(2, 2), { elapsed: 0 }));
      instance.drawFrame(frameRequest(newBuffers(2, 2), { elapsed: 1 }));
      instance.drawFrame(frameRequest(newBuffers(3, 3), { elapsed: 1 }));
      return times;
    };
    expect(withResize(true)).toEqual([0, 1, 2]);
    expect(withResize(false)).toEqual([0, 1, 0]);
  });

  it("counts frames that failed", () => {
    const frames: number[] = [];
    const instance = createReadyInstance({
      main: (_cell: CellInfo, ctx: WallpaperContext) => {
        frames.push(ctx.frame);
        if (ctx.frame === 1) throw new Error("bad frame");
        return "x";
      },
    });
    const buffers = newBuffers(1, 1);
    for (let i = 0; i < 4; i++) instance.drawFrame(frameRequest(buffers));
    expect(frames).toEqual([0, 1, 2, 3]);
  });
});

describe("errors in main", () => {
  it("reports the message and line, and never throws", () => {
    const instance = createReadyInstance(
      evaluateSource(`
exports.main = function (cell) {
  if (cell.x === 2) {
    throw new TypeError("cell blew up");
  }
  return "x";
};`),
    );
    const result = instance.drawFrame(frameRequest(newBuffers()));
    expect(result.outcome).toEqual({
      kind: "frame-failed",
      error: { message: "TypeError: cell blew up", line: 4 },
    });
  });

  it("survives a thrown non-error value and keeps drawing later frames", () => {
    let fail = true;
    const instance = createReadyInstance({
      main: () => {
        if (fail) throw { hostile: true };
        return "x";
      },
    });
    const buffers = newBuffers();
    expect(instance.drawFrame(frameRequest(buffers)).outcome.kind).toBe("frame-failed");
    fail = false;
    expect(instance.drawFrame(frameRequest(buffers)).outcome).toEqual({ kind: "drawn" });
    expect(rowsOf(buffers)).toEqual(["xxxx", "xxxx", "xxxx"]);
  });

  it("has no line for errors raised by the runtime itself", () => {
    const instance = createReadyInstance({ main: () => 5 });
    const result = instance.drawFrame(frameRequest(newBuffers()));
    assert(result.outcome.kind === "frame-failed");
    expect(result.outcome.error.line).toBeNull();
  });
});

describe("plasma from the spec", () => {
  const source = `
const RAMP = " .:-=+*#%@";
exports.main = function (cell, ctx) {
  const t = ctx.time * ctx.params.speed;
  const s = ctx.params.scale;
  const x = cell.x * s;
  const y = (cell.y * s) / ctx.aspect;
  const v = Math.sin(x + t) + Math.sin(y - t * 0.7) + Math.sin((x + y) * 0.5 + t * 0.5);
  const n = (v + 3) / 6;
  return {
    char: RAMP[Math.round(n * (RAMP.length - 1))],
    fg: ctx.hsl(200 + n * 160, 0.7, 0.3 + n * 0.4),
  };
};`;

  it("draws 60 frames without error and with more than one distinct character", () => {
    const instance = createReadyInstance(evaluateSource(source), {
      cols: 40,
      rows: 12,
      params: { speed: 1, scale: 0.1 },
    });
    const buffers = newBuffers(40, 12);
    for (let i = 0; i < 60; i++) {
      const result = instance.drawFrame(
        frameRequest(buffers, { elapsed: 1 / 30, params: { speed: 1, scale: 0.1 } }),
      );
      expect(result).toEqual({ outcome: { kind: "drawn" }, warnings: [] });
    }
    expect(new Set(buffers.chars).size).toBeGreaterThan(1);
  });
});
