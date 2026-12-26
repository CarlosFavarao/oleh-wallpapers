import { describe, expect, it } from "vitest";
import { buildGraph, makeContext, runGraph } from "./compile-test-helpers";
import {
  compileScene,
  drawFrame,
  type FrameFunction,
  loadFrame,
  rowsOf,
  sceneGraph,
} from "./scene-test-helpers";

const TWO_PI = 2 * Math.PI;
const TIMES = [0, 0.3, 1, 2.5, 5, 3.99, 7.25, 10, 33.3, 120.07];

function fract(value: number): number {
  return value - Math.floor(value);
}

function smooth(value: number): number {
  return value * value * (3 - 2 * value);
}

function referenceHash(i: number, j: number, k: number): number {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

function referenceNoise(x: number, y: number, z: number): number {
  const [fx, fy, fz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [i, j, k] = [fx | 0, fy | 0, fz | 0];
  const [sx, sy, sz] = [smooth(x - fx), smooth(y - fy), smooth(z - fz)];
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const corner = (dx: number, dy: number, dz: number) => referenceHash(i + dx, j + dy, k + dz);
  const plane = (dz: number) =>
    lerp(
      lerp(corner(0, 0, dz), corner(1, 0, dz), sx),
      lerp(corner(0, 1, dz), corner(1, 1, dz), sx),
      sy,
    );
  return lerp(plane(0), plane(1), sz);
}

const SCALE = 10;
const OFFSET = 100;
const MOTION_SHAPE = { cols: 300, rows: 1 };

function columnOf(value: number): number {
  return Math.floor(value * SCALE + OFFSET);
}

async function readMotion(
  type: string,
  values: Record<string, unknown>,
  port: string,
  time: number,
): Promise<number> {
  const graph = sceneGraph(
    {
      motion: { type, values },
      scale: { type: "multiply", values: { b: SCALE } },
      shift: { type: "add", values: { b: OFFSET } },
      label: { type: "text", values: { text: "#" } },
      out: { type: "scene" },
    },
    [
      [`motion.${port}`, "scale.a"],
      ["scale.value", "shift.a"],
      ["shift.value", "label.x"],
      ["label.layer", "out.layer1"],
    ],
  );
  const frame = await loadFrame(compileScene(graph));
  const { buffers } = drawFrame(frame, 0, { time, shape: MOTION_SHAPE });
  return rowsOf(buffers)[0]?.indexOf("#") ?? -1;
}

const WAVES = [
  { center: 2, amplitude: 3, period: 4, phase: 0.25 },
  { center: -1, amplitude: 0.5, period: 0.7, phase: -2 },
  { center: 5, amplitude: 2, period: -3, phase: 0 },
  { center: 9, amplitude: 4, period: 0, phase: 0.5 },
  {},
];

describe("wave", () => {
  it.each(WAVES)("follows the spec for %j", async (values) => {
    const { center = 0, amplitude = 1, period = 4, phase = 0 } = values as Record<string, number>;
    for (const time of TIMES) {
      const expected =
        period === 0 ? center : center + amplitude * Math.sin(TWO_PI * (time / period + phase));
      expect(await readMotion("wave", values, "value", time)).toBe(columnOf(expected));
    }
  });
});

const TRAVELS = [
  { from: 0, to: 1, period: 10, phase: 0 },
  { from: 5, to: -5, period: 2.5, phase: 0.3 },
  { from: 1, to: 9, period: 3, phase: -0.75 },
  { from: 4, to: 8, period: 0, phase: 0.5 },
  { from: 2, to: 6, period: -4, phase: 0 },
  {},
];

describe("travel and pingpong", () => {
  it.each(TRAVELS)("travel follows the spec for %j", async (values) => {
    const { from = 0, to = 1, period = 10, phase = 0 } = values as Record<string, number>;
    for (const time of TIMES) {
      const progress = fract(time / period + phase);
      const expected = period === 0 ? from : from + (to - from) * progress;
      expect(await readMotion("travel", values, "value", time)).toBe(columnOf(expected));
    }
  });

  it.each(TRAVELS)("pingpong follows the spec for %j", async (values) => {
    const { from = 0, to = 1, period = 10, phase = 0 } = values as Record<string, number>;
    for (const time of TIMES) {
      const progress = fract(time / period + phase);
      const value = period === 0 ? from : from + (to - from) * (1 - Math.abs(2 * progress - 1));
      const back = period !== 0 && progress >= 0.5 ? 1 : 0;
      expect(await readMotion("pingpong", values, "value", time)).toBe(columnOf(value));
      expect(await readMotion("pingpong", values, "back", time)).toBe(columnOf(back));
    }
  });
});

const WANDERS = [
  { x: 10, y: 4, radius: 4, speed: 0.2, seed: 1 },
  { x: -3, y: 8, radius: 2.5, speed: 1.7, seed: 42 },
  { x: 0, y: 0, radius: 0, speed: 0.2, seed: -5 },
  {},
];

describe("wander", () => {
  it.each(WANDERS)("follows the spec for %j", async (values) => {
    const { x = 0, y = 0, radius = 4, speed = 0.2, seed = 1 } = values as Record<string, number>;
    for (const time of TIMES) {
      const expectedX = x + (referenceNoise(time * speed, seed, 0) * 2 - 1) * radius;
      const expectedY = y + (referenceNoise(time * speed, seed, 7) * 2 - 1) * radius;
      expect(await readMotion("wander", values, "x", time)).toBe(columnOf(expectedX));
      expect(await readMotion("wander", values, "y", time)).toBe(columnOf(expectedY));
    }
  });
});

describe("motion nodes in other graphs", () => {
  it("compute per cell when an input depends on the cell", async () => {
    const graph = sceneGraph(
      {
        cell: { type: "cell" },
        sway: { type: "wave", values: { amplitude: 0.25, period: 4 } },
        ramp: { type: "ramp" },
        bg: { type: "fill" },
        out: { type: "scene" },
      },
      [
        ["cell.u", "sway.center"],
        ["sway.value", "ramp.t"],
        ["ramp.value", "bg.char"],
        ["bg.layer", "out.layer1"],
      ],
    );
    const code = compileScene(graph);
    expect(code.indexOf("Math.sin")).toBeGreaterThan(code.indexOf("for (let column"));
    const reference: FrameFunction = (ctx, _state, grid) => {
      const ramp = " .:-=+*#%@";
      for (let y = 0; y < ctx.rows; y++) {
        for (let x = 0; x < ctx.cols; x++) {
          const u = ctx.cols === 1 ? 0 : x / (ctx.cols - 1);
          const level = u + 0.25 * Math.sin(TWO_PI * (ctx.time / 4));
          grid.set(x, y, ramp[Math.round(Math.min(Math.max(level, 0), 1) * 9)] ?? " ");
        }
      }
    };
    const compiled = await loadFrame(code);
    for (const frame of [0, 7, 40]) {
      expect(rowsOf(drawFrame(compiled, frame).buffers)).toEqual(
        rowsOf(drawFrame(reference, frame).buffers),
      );
    }
  });

  it("work in a graph that ends in output", async () => {
    const graph = buildGraph(
      {
        sway: ["wave", { amplitude: 0.5, center: 0.5, period: 8 }],
        ramp: ["ramp", { chars: "0123456789" }],
        out: ["output"],
      },
      [
        ["sway.value", "ramp.t"],
        ["ramp.value", "out.char"],
      ],
      2,
    );
    const context = makeContext({ time: 2 });
    const result = await runGraph(graph, { context });
    expect(result).toEqual({ char: "9" });
  });
});
