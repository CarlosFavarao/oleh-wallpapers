import { describe, expect, it } from "vitest";
import { hsl } from "../runtime/context";
import type { GridApi, WallpaperContext } from "../runtime/wallpaper-types";
import {
  compileScene,
  drawFrame,
  type FrameFunction,
  loadFrame,
  rowsOf,
  sceneGraph,
  snapshot,
} from "./scene-test-helpers";

const TWO_PI = 2 * Math.PI;
const BACKGROUND = 0x112233;

function referenceHash(i: number, j: number, k: number): number {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

function fract(value: number): number {
  return value - Math.floor(value);
}

type Particles = {
  kind: "fall" | "rise" | "drift" | "twinkle";
  count: number;
  seed: number;
  chars?: string;
  char: string;
  speed: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  color?: number | ((ctx: WallpaperContext) => number);
};

function referenceParticles(ctx: WallpaperContext, grid: GridApi, p: Particles) {
  const { cols, rows, time } = ctx;
  const x0 = p.left * cols;
  const x1 = p.right * cols;
  const y0 = p.top * rows;
  const y1 = p.bottom * rows;
  const w = x1 - x0;
  const h = y1 - y0;
  if (w <= 0 || h <= 0) return;
  const color = typeof p.color === "function" ? p.color(ctx) : p.color;
  for (let i = 0; i < p.count; i++) {
    const r1 = referenceHash(i, p.seed, 0);
    const r2 = referenceHash(i, p.seed, 1);
    const r3 = referenceHash(i, p.seed, 2);
    const v = p.speed * (4 + 8 * r3);
    let x = 0;
    let y = 0;
    if (p.kind === "fall") {
      x = x0 + r1 * w;
      y = y0 + fract(r2 + (time * v) / h) * h;
    } else if (p.kind === "rise") {
      x = x0 + r1 * w + Math.sin(time * 2 + r3 * TWO_PI);
      y = y1 - fract(r2 + (time * v) / h) * h;
    } else if (p.kind === "drift") {
      x = x0 + fract(r1 + (time * v) / w) * w;
      y = y0 + r2 * h + Math.sin(time + r3 * TWO_PI);
    } else {
      x = x0 + r1 * w;
      y = y0 + r2 * h;
      if (!(Math.sin(time * p.speed * (1 + r3) * 3 + r1 * TWO_PI) > 0)) continue;
    }
    const glyphs = [...(p.chars ?? p.char)];
    const glyph = glyphs[Math.floor(r3 * glyphs.length)] ?? " ";
    const column = Math.floor(x);
    const row = Math.floor(y);
    const below = grid.get(column, row);
    if (below) grid.set(column, row, glyph, color, below.bg);
  }
}

function particleScene(
  values: Record<string, unknown>,
  wires: readonly (readonly [string, string])[] = [],
  extra: Record<string, { type: string; values?: Record<string, unknown> }> = {},
) {
  return sceneGraph(
    {
      ...extra,
      back: { type: "fill", values: { bg: "#112233" } },
      dust: { type: "particles", values },
      out: { type: "scene" },
    },
    [...wires, ["back.layer", "out.layer1"], ["dust.layer", "out.layer2"]],
  );
}

function underBackground(particles: Particles): FrameFunction {
  return (ctx, _state, grid) => {
    grid.fill(" ", undefined, BACKGROUND);
    referenceParticles(ctx, grid, particles);
  };
}

const REGIONS = {
  full: { left: 0, right: 1, top: 0, bottom: 1 },
  partial: { left: 0.2, right: 0.8, top: 0.1, bottom: 0.7 },
  outside: { left: -0.5, right: 0.5, top: 0.6, bottom: 1.6 },
  emptyWidth: { left: 0.5, right: 0.5, top: 0, bottom: 1 },
  invertedHeight: { left: 0, right: 1, top: 0.8, bottom: 0.2 },
};

const KINDS = ["fall", "rise", "drift", "twinkle"] as const;
const SHAPES = [
  { cols: 40, rows: 12 },
  { cols: 17, rows: 9 },
];
const FRAMES = [0, 1, 9, 140];

describe("particles layers", () => {
  const cases = KINDS.flatMap((kind) =>
    [undefined, "*+."].flatMap((chars) =>
      Object.entries(REGIONS).map(([name, region]) => ({ kind, chars, name, region })),
    ),
  );

  it.each(cases)(
    "matches the spec for $kind with chars $chars in the $name region",
    async ({ kind, chars, region }) => {
      const particles: Particles = {
        kind,
        count: 60,
        seed: 7,
        ...(chars ? { chars } : {}),
        char: "@",
        speed: 1.5,
        ...region,
      };
      const { chars: _unused, ...values } = particles;
      const code = compileScene(particleScene({ ...values, ...(chars ? { chars } : {}) }));
      const compiled = await loadFrame(code);
      const reference = underBackground(particles);
      for (const shape of SHAPES) {
        for (const frame of FRAMES) {
          expect(snapshot(drawFrame(compiled, frame, { shape }).buffers)).toEqual(
            snapshot(drawFrame(reference, frame, { shape }).buffers),
          );
        }
      }
    },
  );

  it("draws something for the full region, so the comparison is not trivially empty", async () => {
    const code = compileScene(particleScene({ kind: "fall", count: 60, seed: 7, char: "@" }));
    const { buffers } = drawFrame(await loadFrame(code), 3, { shape: { cols: 40, rows: 12 } });
    expect(rowsOf(buffers).join("")).toContain("@");
  });

  it("keeps the background under the particles", async () => {
    const code = compileScene(particleScene({ kind: "fall", count: 200, seed: 1, char: "@" }));
    const { buffers } = drawFrame(await loadFrame(code), 3, { shape: { cols: 20, rows: 8 } });
    expect([...buffers.bg].every((bg) => bg === BACKGROUND)).toBe(true);
  });

  it("follows the spec for a wired char, color and speed, a seed that is negative and 2000 particles", async () => {
    const wires = [
      ["glyph.value", "dust.char"],
      ["clock.time", "tone.h"],
      ["tone.value", "dust.color"],
      ["clock.frame", "pace.a"],
      ["pace.value", "dust.speed"],
    ] as const;
    const code = compileScene(
      particleScene({ kind: "drift", count: 2000, seed: -3 }, wires, {
        glyph: { type: "char", values: { value: "#" } },
        clock: { type: "time" },
        tone: { type: "hsl", values: { s: 1, l: 0.5 } },
        pace: { type: "multiply", values: { b: 0.01 } },
      }),
    );
    const reference: FrameFunction = (ctx, _state, grid) => {
      grid.fill(" ", undefined, BACKGROUND);
      referenceParticles(ctx, grid, {
        kind: "drift",
        count: 2000,
        seed: -3,
        char: "#",
        speed: ctx.frame * 0.01,
        left: 0,
        right: 1,
        top: 0,
        bottom: 1,
        color: hsl(ctx.time, 1, 0.5),
      });
    };
    const compiled = await loadFrame(code);
    for (const frame of [0, 5, 30]) {
      expect(snapshot(drawFrame(compiled, frame).buffers)).toEqual(
        snapshot(drawFrame(reference, frame).buffers),
      );
    }
  });

  it("reads a non-finite speed or region edge as 0", async () => {
    const hostile = sceneGraph(
      {
        huge: { type: "multiply", values: { a: 1e308, b: 10 } },
        dust: { type: "particles", values: { kind: "fall", count: 30, seed: 2, char: "x" } },
        out: { type: "scene" },
      },
      [
        ["huge.value", "dust.speed"],
        ["huge.value", "dust.left"],
        ["dust.layer", "out.layer1"],
      ],
    );
    const tame = sceneGraph(
      {
        dust: {
          type: "particles",
          values: { kind: "fall", count: 30, seed: 2, char: "x", speed: 0, left: 0 },
        },
        out: { type: "scene" },
      },
      [["dust.layer", "out.layer1"]],
    );
    const options = { shape: { cols: 30, rows: 10 } };
    expect(snapshot(drawFrame(await loadFrame(compileScene(hostile)), 4, options).buffers)).toEqual(
      snapshot(drawFrame(await loadFrame(compileScene(tame)), 4, options).buffers),
    );
  });

  it("keeps chars with template and script syntax as glyphs", async () => {
    const chars = "`$<\\\"'";
    const code = compileScene(particleScene({ kind: "twinkle", count: 400, seed: 1, chars }));
    expect(code).not.toContain("</script>");
    const { buffers } = drawFrame(await loadFrame(code), 2, { shape: { cols: 40, rows: 12 } });
    const seen = new Set(rowsOf(buffers).join(""));
    for (const glyph of seen) expect([" ", ...chars]).toContain(glyph);
  });
});
