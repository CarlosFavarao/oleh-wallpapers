import { describe, expect, it } from "vitest";
import { buildGraph, evaluateNode, readNonFiniteInput, runGraph } from "./compile-test-helpers";

function hash(i: number, j: number, k: number): number {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

function smooth(f: number): number {
  return f * f * (3 - 2 * f);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function referenceNoise(x: number, y: number, z: number): number {
  const i = Math.floor(x) | 0;
  const j = Math.floor(y) | 0;
  const k = Math.floor(z) | 0;
  const sx = smooth(x - Math.floor(x));
  const sy = smooth(y - Math.floor(y));
  const sz = smooth(z - Math.floor(z));
  const plane = (dk: number) =>
    lerp(
      lerp(hash(i, j, k + dk), hash(i + 1, j, k + dk), sx),
      lerp(hash(i, j + 1, k + dk), hash(i + 1, j + 1, k + dk), sx),
      sy,
    );
  return lerp(plane(0), plane(1), sz);
}

function* sampleCoordinates(count: number): Generator<[number, number, number]> {
  let state = 12345;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const scales = [1, 10, 1000, 1e6, 3e9, 1e12];
  for (let n = 0; n < count; n++) {
    const pick = () => (next() - 0.5) * 2 * (scales[Math.floor(next() * scales.length)] ?? 1);
    yield [pick(), pick(), pick()];
  }
}

describe("compiled noise nodes", () => {
  const noiseAt = (x: number, y: number, z: number) => evaluateNode("noise", { x, y, z });

  it("matches the spec on annotated values", async () => {
    expect(await noiseAt(0, 0, 0)).toBe(0);
    expect(await noiseAt(1, 2, 3)).toBe(0.03499027504585683);
    expect(await noiseAt(-1, -2, -3)).toBe(0.7212897248100489);
    expect(await noiseAt(0.5, 0.5, 0.5)).toBe(0.4471944796096068);
    expect(await noiseAt(-7.25, 3.75, 100.125)).toBe(0.45713977659559113);
  });

  it("matches a reference of the spec pseudocode on 1000 points", async () => {
    for (const [x, y, z] of sampleCoordinates(1000)) {
      expect(await noiseAt(x, y, z)).toBe(referenceNoise(x, y, z));
    }
  });

  it("stays in [0, 1) with negative, large and fractional coordinates", async () => {
    for (const [x, y, z] of [
      [-0.0001, 1e-9, -1e-9],
      [2 ** 31, -(2 ** 31) - 1, 2 ** 32 + 0.5],
      [-123456.789, 98765.4321, -0.5],
    ] as const) {
      const value = (await noiseAt(x, y, z)) as number;
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

const ART = "<a(\n#\n/\\";

describe("compiled sprite nodes", () => {
  const glyph = (
    cellX: number,
    cellY: number,
    values: Record<string, unknown> = {},
    port = "char",
  ) =>
    evaluateNode(
      "sprite",
      { art: ART, x: 2, y: 1, ...values },
      { port, cell: { x: cellX, y: cellY } },
    );

  it("draws with the top left corner at floor(x), floor(y)", async () => {
    expect(await glyph(2, 1)).toBe("<");
    expect(await glyph(3, 1)).toBe("a");
    expect(await glyph(4, 1)).toBe("(");
    expect(await glyph(2, 2)).toBe("#");
    expect(await glyph(2, 3)).toBe("/");
    expect(await glyph(3, 3)).toBe("\\");
  });

  it("completes short lines with spaces and reports the mask", async () => {
    expect(await glyph(3, 2)).toBe(" ");
    expect(await glyph(4, 3)).toBe(" ");
    expect(await glyph(2, 2, {}, "mask")).toBe(1);
    expect(await glyph(3, 2, {}, "mask")).toBe(0);
    expect(await glyph(4, 3, {}, "mask")).toBe(0);
  });

  it("gives a space and mask 0 outside of the drawing", async () => {
    for (const [x, y] of [
      [1, 1],
      [2, 0],
      [5, 1],
      [2, 4],
      [-3, -3],
    ] as const) {
      expect(await glyph(x, y)).toBe(" ");
      expect(await glyph(x, y, {}, "mask")).toBe(0);
    }
  });

  it("floors fractional and negative positions and handles faraway drawings", async () => {
    expect(await glyph(2, 1, { x: 2.99, y: 1.99 })).toBe("<");
    expect(await glyph(-1, 1, { x: -0.5, y: 1 })).toBe("<");
    expect(await glyph(0, 1, { x: -0.5, y: 1 })).toBe("a");
    expect(await glyph(0, 0, { x: -10, y: -10 })).toBe(" ");
    expect(await glyph(0, 0, { x: 1e300, y: -1e300 })).toBe(" ");
    expect(await glyph(2, 1, { x: 1e300, y: 1 }, "mask")).toBe(0);
  });

  it("mirrors with flip >= 0.5 and swaps paired characters", async () => {
    const mirroredRow = async (cellY: number, flip: number) => {
      const cells = await Promise.all([2, 3, 4].map((x) => glyph(x, cellY, { flip })));
      return cells.join("");
    };
    expect(await mirroredRow(1, 0.49)).toBe("<a(");
    expect(await mirroredRow(1, 0.5)).toBe(")a>");
    expect(await mirroredRow(2, 1)).toBe("  #");
    expect(await mirroredRow(3, 1)).toBe(" /\\");
  });

  it("reads flip from a wire on every call", async () => {
    const graph = buildGraph(
      {
        flip: ["number", { value: 1 }],
        sprite: ["sprite", { art: ART }],
        out: ["output"],
      },
      [
        ["flip.value", "sprite.flip"],
        ["sprite.char", "out.char"],
      ],
    );
    expect(await runGraph(graph, { cell: { x: 0, y: 0 } })).toEqual({ char: ")" });
    expect(await runGraph(graph, { cell: { x: 2, y: 0 } })).toEqual({ char: ">" });
  });

  it("draws nothing for an empty art", async () => {
    expect(await glyph(2, 1, { art: "" })).toBe(" ");
    expect(await glyph(2, 1, { art: "" }, "mask")).toBe(0);
  });

  it("keeps characters that are spaces out of the mask but not other glyphs", async () => {
    expect(await glyph(2, 1, { art: "█ ·" }, "mask")).toBe(1);
    expect(await glyph(3, 1, { art: "█ ·" }, "mask")).toBe(0);
    expect(await glyph(4, 1, { art: "█ ·" })).toBe("·");
  });
});

describe("compiled sprite nodes with non finite inputs", () => {
  it.each(["x", "y", "flip"])("read NaN and infinity on %s as 0", async (input) => {
    const { actual, expected } = await readNonFiniteInput("sprite", { art: "<" }, input, "char", {
      x: 0,
      y: 0,
    });
    expect(expected).toEqual({ char: "<" });
    expect(actual).toEqual([expected, expected, expected]);
  });
});
