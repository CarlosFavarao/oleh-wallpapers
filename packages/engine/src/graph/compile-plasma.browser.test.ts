import { afterEach, describe, expect, it, vi } from "vitest";
import type { GridBuffers } from "../grid-buffers";
import type { RuntimeError } from "../runtime/protocol";
import { WallpaperHost } from "../runtime/wallpaper-host";
import { buildGraph, compileOrThrow, manifestWith } from "./compile-test-helpers";

const PLASMA_PARAMS = {
  speed: { type: "number", label: "Speed", min: 0.1, max: 3, step: 0.1, default: 1 },
  scale: { type: "number", label: "Scale", min: 0.02, max: 0.3, step: 0.01, default: 0.1 },
};

const SPEC_PLASMA = `const RAMP = " .:-=+*#%@";

export function main(cell, ctx) {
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
}
`;

function plasmaGraph() {
  return buildGraph(
    {
      cell: ["cell"],
      time: ["time"],
      speed: ["param", { name: "speed" }],
      scale: ["param", { name: "scale" }],
      t: ["multiply"],
      x: ["multiply"],
      ys: ["multiply"],
      y: ["divide"],
      xt: ["add"],
      s1: ["sin"],
      t07: ["multiply", { b: 0.7 }],
      yt: ["subtract"],
      s2: ["sin"],
      xy: ["add"],
      half: ["multiply", { b: 0.5 }],
      t05: ["multiply", { b: 0.5 }],
      mid: ["add"],
      s3: ["sin"],
      s12: ["add"],
      v: ["add"],
      v3: ["add", { b: 3 }],
      n: ["divide", { b: 6 }],
      ramp: ["ramp", { chars: " .:-=+*#%@" }],
      hueSpan: ["multiply", { b: 160 }],
      hue: ["add", { a: 200 }],
      lightSpan: ["multiply", { b: 0.4 }],
      light: ["add", { a: 0.3 }],
      color: ["hsl", { s: 0.7 }],
      out: ["output"],
    },
    [
      ["time.time", "t.a"],
      ["speed.value", "t.b"],
      ["cell.x", "x.a"],
      ["scale.value", "x.b"],
      ["cell.y", "ys.a"],
      ["scale.value", "ys.b"],
      ["ys.value", "y.a"],
      ["cell.aspect", "y.b"],
      ["x.value", "xt.a"],
      ["t.value", "xt.b"],
      ["xt.value", "s1.x"],
      ["t.value", "t07.a"],
      ["y.value", "yt.a"],
      ["t07.value", "yt.b"],
      ["yt.value", "s2.x"],
      ["x.value", "xy.a"],
      ["y.value", "xy.b"],
      ["xy.value", "half.a"],
      ["t.value", "t05.a"],
      ["half.value", "mid.a"],
      ["t05.value", "mid.b"],
      ["mid.value", "s3.x"],
      ["s1.value", "s12.a"],
      ["s2.value", "s12.b"],
      ["s12.value", "v.a"],
      ["s3.value", "v.b"],
      ["v.value", "v3.a"],
      ["v3.value", "n.a"],
      ["n.value", "ramp.t"],
      ["n.value", "hueSpan.a"],
      ["hueSpan.value", "hue.b"],
      ["n.value", "lightSpan.a"],
      ["lightSpan.value", "light.b"],
      ["hue.value", "color.h"],
      ["light.value", "color.l"],
      ["ramp.value", "out.char"],
      ["color.value", "out.fg"],
    ],
  );
}

function sideBySide(graphCode: string, handCode: string): string {
  const graph = graphCode.replace("export function main", "function graphMain");
  const hand = handCode.replace("export function main", "function handMain");
  return `${graph}
${hand}
export function main(cell, ctx) {
  const shifted = { ...ctx, time: ctx.frame * 2.5 + 0.3 };
  const drawn = graphMain(cell, shifted);
  const expected = handMain(cell, shifted);
  if (drawn.char !== expected.char || drawn.fg !== expected.fg || drawn.bg !== expected.bg) {
    throw new Error("mismatch at " + cell.x + "," + cell.y + " frame " + ctx.frame);
  }
  return drawn;
}
`;
}

type Run = { frames: GridBuffers[]; errors: RuntimeError[]; host: WallpaperHost };

const hosts: WallpaperHost[] = [];

function start(code: string): Run {
  const run: Run = { frames: [], errors: [], host: undefined as never };
  const host = new WallpaperHost({
    manifest: manifestWith(PLASMA_PARAMS),
    code,
    shape: { cols: 40, rows: 12, aspect: 0.5 },
    overrides: { speed: 1.7, scale: 0.13 },
    onFrame: (buffers) =>
      run.frames.push({
        ...buffers,
        chars: buffers.chars.slice(),
        fg: buffers.fg.slice(),
        bg: buffers.bg.slice(),
      }),
    onError: (error) => run.errors.push(error),
    onWarning: () => {},
    onStopped: () => {},
  });
  run.host = host;
  hosts.push(host);
  return run;
}

afterEach(() => {
  for (const host of hosts.splice(0)) host.dispose();
});

const graphCode = () => compileOrThrow(plasmaGraph(), manifestWith(PLASMA_PARAMS));

describe("a graph that reproduces the plasma of the spec", () => {
  it("draws the same grid as the hand written main.js, cell by cell, over several times", async () => {
    const run = start(sideBySide(graphCode(), SPEC_PLASMA));
    await vi.waitFor(() => expect(run.frames.length).toBeGreaterThanOrEqual(4), { timeout: 5000 });
    expect(run.errors).toEqual([]);
    const [first, second, third] = run.frames;
    for (const frame of [first, second, third]) {
      expect(frame?.chars.some((char) => char !== 0x20)).toBe(true);
      expect(new Set(frame?.fg).size).toBeGreaterThan(5);
    }
    expect(second?.chars).not.toEqual(first?.chars);
    expect(third?.fg).not.toEqual(second?.fg);
  });

  it("is caught when the hand written version differs by one constant", async () => {
    const run = start(sideBySide(graphCode(), SPEC_PLASMA.replace("t * 0.7", "t * 0.71")));
    await vi.waitFor(() => expect(run.errors.length).toBeGreaterThan(0), { timeout: 5000 });
    expect(run.errors[0]?.message).toContain("mismatch at");
  });

  it("runs on its own inside the worker", async () => {
    const run = start(graphCode());
    await vi.waitFor(() => expect(run.frames.length).toBeGreaterThanOrEqual(3), { timeout: 5000 });
    expect(run.errors).toEqual([]);
    expect(run.frames[0]?.chars.length).toBe(40 * 12);
  });

  it("keeps drawing when a number overflows to infinity and becomes NaN", async () => {
    const graph = buildGraph(
      {
        tiny: ["divide", { a: 1, b: 5e-324 }],
        wave: ["sin"],
        ramp: ["ramp"],
        out: ["output"],
      },
      [
        ["tiny.value", "wave.x"],
        ["wave.value", "ramp.t"],
        ["ramp.value", "out.char"],
      ],
    );
    const run = start(compileOrThrow(graph, manifestWith(PLASMA_PARAMS)));
    await vi.waitFor(() => expect(run.frames.length).toBeGreaterThanOrEqual(3), { timeout: 5000 });
    expect(run.errors).toEqual([]);
    expect(run.frames[0]?.chars.every((char) => char === 0x20)).toBe(true);
  });
});
