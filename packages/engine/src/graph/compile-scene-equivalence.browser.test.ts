import { afterEach, assert, describe, expect, it, vi } from "vitest";
import type { GridBuffers } from "../grid-buffers";
import { WallpaperHost } from "../runtime/wallpaper-host";
import { manifestWith } from "./compile-test-helpers";
import {
  compileScene,
  drawFrame,
  loadFrame,
  makeSprite,
  sceneGraph,
  snapshot,
} from "./scene-test-helpers";

const FISH = makeSprite("fish", {
  width: 4,
  height: 2,
  chars: ["><> ", " ~~ "],
  fg: [`${"ff8800".repeat(3)}------`, `------${"3366cc".repeat(2)}------`],
  bg: ["------------------------", "------------------------"],
});

const CRAB = "<(o)>\n /_\\";

const GRAPH = sceneGraph(
  {
    cell: { type: "cell" },
    clock: { type: "time" },
    scale: { type: "multiply", values: { b: 360 } },
    glow: { type: "hsl", values: { s: 1, l: 0.5 } },
    ramp: { type: "ramp" },
    lower: { type: "step", values: { edge: 0.25 } },
    sea: { type: "fill", values: { bg: "#0a1a2a" } },
    swim: { type: "pingpong", values: { from: 0, to: 20, period: 5 } },
    fish: { type: "spriteLayer", values: { sprite: "fish", y: 2 } },
    bob: { type: "wave", values: { center: 6, amplitude: 2, period: 3 } },
    pace: { type: "pingpong", values: { from: 4, to: 24, period: 7 } },
    shine: { type: "hsl", values: { s: 1, l: 0.6 } },
    hue: { type: "multiply", values: { b: 20 } },
    crab: { type: "spriteLayer", values: { art: CRAB } },
    bubbles: { type: "particles", values: { kind: "rise", count: 50, seed: 9, chars: "o." } },
    top: { type: "number", values: { value: 0.2 } },
    drift: { type: "wander", values: { x: 10, radius: 3, seed: 4 } },
    label: { type: "text", values: { text: "Oleh", y: 1 } },
    out: { type: "scene" },
  },
  [
    ["cell.v", "scale.a"],
    ["scale.value", "glow.h"],
    ["glow.value", "sea.fg"],
    ["cell.u", "ramp.t"],
    ["ramp.value", "sea.char"],
    ["cell.v", "lower.x"],
    ["lower.value", "sea.mask"],
    ["swim.value", "fish.x"],
    ["swim.back", "fish.flip"],
    ["bob.value", "crab.y"],
    ["pace.value", "crab.x"],
    ["pace.back", "crab.flip"],
    ["clock.time", "hue.a"],
    ["hue.value", "shine.h"],
    ["shine.value", "crab.tint"],
    ["top.value", "bubbles.top"],
    ["drift.x", "label.x"],
    ["sea.layer", "out.layer1"],
    ["fish.layer", "out.layer2"],
    ["crab.layer", "out.layer3"],
    ["bubbles.layer", "out.layer4"],
    ["label.layer", "out.layer5"],
  ],
);

const HAND_WRITTEN = String.raw`
const RAMP = " .:-=+*#%@";
const PAIRS = { "(": ")", ")": "(", "[": "]", "]": "[", "{": "}", "}": "{", "<": ">", ">": "<", "/": "\\", "\\": "/" };
const CRAB = ${JSON.stringify(CRAB)};

function fract(value) {
  return value - Math.floor(value);
}

function hash(i, j, k) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

function noise(x, y, z) {
  const fx = Math.floor(x), fy = Math.floor(y), fz = Math.floor(z);
  const i = fx | 0, j = fy | 0, k = fz | 0;
  const s = (t) => t * t * (3 - 2 * t);
  const sx = s(x - fx), sy = s(y - fy), sz = s(z - fz);
  const mix = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => hash(i + dx, j + dy, k + dz);
  const plane = (dz) => mix(mix(c(0, 0, dz), c(1, 0, dz), sx), mix(c(0, 1, dz), c(1, 1, dz), sx), sy);
  return mix(plane(0), plane(1), sz);
}

function pingpong(time, from, to, period) {
  const p = fract(time / period);
  return { value: from + (to - from) * (1 - Math.abs(2 * p - 1)), back: p >= 0.5 };
}

function drawCrab(grid, x, y, flip, tint) {
  const lines = CRAB.split("\n");
  const width = Math.max(...lines.map((line) => line.length));
  lines.forEach((line, row) => {
    const glyphs = [...line.padEnd(width, " ")];
    const shown = flip ? glyphs.map((glyph) => PAIRS[glyph] ?? glyph).reverse() : glyphs;
    shown.forEach((glyph, column) => {
      if (glyph === " ") return;
      const here = grid.get(Math.floor(x) + column, Math.floor(y) + row);
      if (here) grid.set(Math.floor(x) + column, Math.floor(y) + row, glyph, tint, here.bg);
    });
  });
}

function bubbles(ctx, grid) {
  const x0 = 0, x1 = ctx.cols, y0 = 0.2 * ctx.rows, y1 = ctx.rows;
  const w = x1 - x0, h = y1 - y0;
  for (let i = 0; i < 50; i++) {
    const r1 = hash(i, 9, 0), r2 = hash(i, 9, 1), r3 = hash(i, 9, 2);
    const v = 1 * (4 + 8 * r3);
    const x = x0 + r1 * w + Math.sin(ctx.time * 2 + r3 * 2 * Math.PI);
    const y = y1 - fract(r2 + ctx.time * v / h) * h;
    const glyph = ["o", "."][Math.floor(r3 * 2)];
    const here = grid.get(Math.floor(x), Math.floor(y));
    if (here) grid.set(Math.floor(x), Math.floor(y), glyph, undefined, here.bg);
  }
}

export function frame(ctx, state, grid) {
  for (let y = 0; y < ctx.rows; y++) {
    for (let x = 0; x < ctx.cols; x++) {
      const u = ctx.cols === 1 ? 0 : x / (ctx.cols - 1);
      const v = ctx.rows === 1 ? 0 : y / (ctx.rows - 1);
      if (v < 0.25) continue;
      grid.set(x, y, RAMP[Math.round(Math.min(Math.max(u, 0), 1) * 9)], ctx.hsl(v * 360, 1, 0.5), 0x0a1a2a);
    }
  }
  const swim = pingpong(ctx.time, 0, 20, 5);
  grid.sprite(ctx.sprites.fish, swim.value, 2, { flip: swim.back });
  const pace = pingpong(ctx.time, 4, 24, 7);
  const bob = 6 + 2 * Math.sin(2 * Math.PI * (ctx.time / 3 + 0));
  drawCrab(grid, pace.value, bob, pace.back, ctx.hsl(ctx.time * 20, 1, 0.6));
  bubbles(ctx, grid);
  const label = 10 + (noise(ctx.time * 0.2, 4, 0) * 2 - 1) * 3;
  grid.text(Math.floor(label), 1, "Oleh");
}
`;

const MEDIUM = { cols: 40, rows: 12 };
const SHAPES = [{ cols: 1, rows: 1 }, { cols: 9, rows: 6 }, MEDIUM, { cols: 120, rows: 34 }];
const FRAMES = [0, 1, 2, 31, 77, 150, 299, 1000];

const hosts: WallpaperHost[] = [];

afterEach(() => {
  for (const host of hosts.splice(0)) host.dispose();
});

function firstFrameInWorker(code: string, shape: { cols: number; rows: number }) {
  let captured: ReturnType<typeof snapshot> | null = null;
  const host = new WallpaperHost({
    manifest: manifestWith(),
    code,
    shape: { ...shape, aspect: 0.5 },
    overrides: {},
    sprites: [FISH],
    onFrame(buffers: GridBuffers) {
      captured ??= snapshot(buffers);
    },
    onError: (error) => {
      throw new Error(error.message);
    },
    onWarning: (message) => {
      throw new Error(message);
    },
    onStopped: (reason) => {
      throw new Error(`stopped: ${JSON.stringify(reason)}`);
    },
  });
  hosts.push(host);
  return vi.waitFor(
    () => {
      assert(captured, "a frame should have been drawn");
      return captured;
    },
    { timeout: 5000 },
  );
}

describe("a scene graph and a hand-written grid wallpaper", () => {
  const compiled = compileScene(GRAPH, ["fish"]);

  it("draw the same cells, colors and backgrounds over many frames and sizes", async () => {
    const generated = await loadFrame(compiled);
    const written = await loadFrame(HAND_WRITTEN);
    for (const shape of SHAPES) {
      for (const frame of FRAMES) {
        const options = { shape, sprites: [FISH] };
        const actual = drawFrame(generated, frame, options);
        const expected = drawFrame(written, frame, options);
        expect(snapshot(actual.buffers), `${shape.cols}x${shape.rows} frame ${frame}`).toEqual(
          snapshot(expected.buffers),
        );
        expect(actual.warnings).toEqual(expected.warnings);
      }
    }
  });

  it("is not an empty picture", async () => {
    const generated = await loadFrame(compiled);
    const { buffers } = drawFrame(generated, 77, { shape: MEDIUM, sprites: [FISH] });
    const text = snapshot(buffers)
      .chars.map((code) => String.fromCodePoint(code))
      .join("");
    expect(text).toContain("Oleh");
    expect(text).toContain(">");
    expect(new Set(snapshot(buffers).fg).size).toBeGreaterThan(5);
  });

  it("draw the same first frame in a real Worker", async () => {
    const shape = MEDIUM;
    const [fromGraph, fromHand] = await Promise.all([
      firstFrameInWorker(compiled, shape),
      firstFrameInWorker(HAND_WRITTEN, shape),
    ]);
    expect(fromGraph).toEqual(fromHand);
    expect(fromGraph.chars.some((code) => code !== 0x20)).toBe(true);
  });
});
