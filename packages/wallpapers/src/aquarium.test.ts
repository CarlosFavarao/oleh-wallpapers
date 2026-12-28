import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  type Graph,
  type GraphGroup,
  type ParamValues,
  parseGraph,
  parseManifest,
  resolveParams,
  type Sprite,
} from "@oleh-wallpapers/engine";
import { assert, describe, expect, test } from "vitest";
import { readJson, readSprites, SRC } from "./graph-test-helpers";

const FOLDER = join(SRC, "aquarium");
const REFERENCE = join(SRC, "aquarium-reference-frame.txt");
const FPS = 30;
const SPACE = 0x20;
const BUBBLE_GLYPHS = new Set([..."o○O°"].map((char) => char.codePointAt(0)));
const BUBBLE_COLOR = 0xd6f3ff;

function loadGraph(): Graph {
  const parsed = parseGraph(readJson(join(FOLDER, "graph.json")));
  assert(parsed.ok, "graph.json must parse");
  return parsed.value;
}

const graph = loadGraph();
const parsedManifest = parseManifest(readJson(join(FOLDER, "manifest.json")));
assert(parsedManifest.ok, "manifest.json must parse");
const manifest = parsedManifest.value;
const sprites = readSprites(FOLDER);
const spriteTable = Object.freeze(
  Object.fromEntries(sprites.map((sprite) => [sprite.name, sprite])),
);

type SceneModule = { frame(ctx: object, state: undefined, grid: Grid): void };

const scene: SceneModule = await import(pathToFileURL(join(FOLDER, "main.js")).href);
const reference: SceneModule = await import(
  `data:text/javascript,${encodeURIComponent(readFileSync(REFERENCE, "utf8"))}`
);

type Size = { cols: number; rows: number };
type Grid = Size & {
  chars: Uint32Array;
  fg: Uint32Array;
  bg: Uint32Array;
  set(x: number, y: number, char: number, fg?: number): void;
  sprite(sprite: Sprite, x: number, y: number, options?: { flip?: boolean; tint?: number }): void;
  text(x: number, y: number, text: string, fg?: number): void;
};

function createGrid({ cols, rows }: Size): Grid {
  const size = cols * rows;
  const chars = new Uint32Array(size).fill(SPACE);
  const fg = new Uint32Array(size);
  const bg = new Uint32Array(size);
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < cols && y < rows;
  return {
    cols,
    rows,
    chars,
    fg,
    bg,
    set(x, y, char, color) {
      if (!inside(Math.floor(x), Math.floor(y))) return;
      const index = Math.floor(y) * cols + Math.floor(x);
      chars[index] = char;
      if (color !== undefined) fg[index] = color;
    },
    sprite(sprite, x, y, options = {}) {
      const left = Math.floor(x);
      const top = Math.floor(y);
      for (let row = 0; row < sprite.height; row++) {
        for (let column = 0; column < sprite.width; column++) {
          if (!inside(left + column, top + row)) continue;
          const source = row * sprite.width + (options.flip ? sprite.width - 1 - column : column);
          const char = sprite.chars[source] ?? SPACE;
          const background = sprite.bg[source] ?? -1;
          if (char === SPACE && background < 0) continue;
          const index = (top + row) * cols + left + column;
          chars[index] = char;
          fg[index] = options.tint ?? Math.max(sprite.fg[source] ?? 0, 0);
          if (background >= 0) bg[index] = background;
        }
      }
    },
    text(x, y, text, color) {
      [...text].forEach((char, offset) => {
        this.set(x + offset, y, char.codePointAt(0) ?? SPACE, color);
      });
    },
  };
}

function drawFrame(
  module: SceneModule,
  size: Size,
  params: Partial<ParamValues>,
  frame: number,
): Grid {
  const grid = createGrid(size);
  const ctx = {
    ...size,
    aspect: 0.5,
    time: frame / FPS,
    dt: frame === 0 ? 0 : 1 / FPS,
    frame,
    params,
    sprites: spriteTable,
  };
  module.frame(ctx, undefined, grid);
  return grid;
}

function run(
  size: Size,
  overrides: Partial<ParamValues>,
  seconds: number,
  onFrame?: (grid: Grid) => void,
): Grid {
  const params = { ...resolveParams(manifest, {}), ...overrides };
  let grid = createGrid(size);
  for (let frame = 0; frame <= seconds * FPS; frame++) {
    grid = drawFrame(scene, size, params, frame);
    onFrame?.(grid);
  }
  return grid;
}

function differingCells(actual: Grid, expected: Grid): string[] {
  const found: string[] = [];
  for (let index = 0; index < actual.chars.length && found.length < 5; index++) {
    for (const field of ["chars", "fg", "bg"] as const) {
      if (actual[field][index] === expected[field][index]) continue;
      const x = index % actual.cols;
      const y = Math.floor(index / actual.cols);
      found.push(`${field} at ${x},${y}: ${actual[field][index]} != ${expected[field][index]}`);
    }
  }
  return found;
}

function group(id: string): GraphGroup {
  const found = graph.groups?.find((candidate) => candidate.id === id);
  assert(found, `group ${id} must exist`);
  return found;
}

function uses(id: string) {
  return graph.nodes.filter((node) => node.type === "group" && node.values?.group === id);
}

function dominantColor(sprite: Sprite | undefined): number {
  const counts = new Map<number, number>();
  for (const color of sprite?.fg ?? []) counts.set(color, (counts.get(color) ?? 0) + 1);
  return [...counts].filter(([color]) => color >= 0).sort((a, b) => b[1] - a[1])[0]?.[0] ?? -1;
}

describe("aquarium", () => {
  test("renders with an 8 px font, 30 fps and a low glow", () => {
    expect(manifest.render.fontSize).toBe(8);
    expect(manifest.render.fps).toBe(30);
    expect(manifest.render.glow).toBeGreaterThanOrEqual(0.2);
    expect(manifest.render.glow).toBeLessThanOrEqual(0.35);
  });

  test("declares speed, bubbles and water, each read by a param node", () => {
    expect(Object.keys(manifest.params).sort()).toEqual(["bubbles", "speed", "water"]);
    const scopes = [graph.nodes, ...(graph.groups ?? []).map((entry) => entry.nodes)];
    const read = scopes.flat().filter((node) => node.type === "param");
    expect(new Set(read.map((node) => node.values?.name))).toEqual(
      new Set(Object.keys(manifest.params)),
    );
  });

  test("is a scene graph with at most 25 nodes on the top level", () => {
    expect(graph.graphVersion).toBe(2);
    expect(graph.nodes.filter((node) => node.type === "scene")).toHaveLength(1);
    expect(graph.nodes.length).toBeLessThanOrEqual(25);
  });

  test("uses the fish group at least four times with three species and different paths", () => {
    const fish = uses("fish");
    expect(fish.length).toBeGreaterThanOrEqual(4);
    expect(new Set(fish.map((node) => node.values?.species)).size).toBeGreaterThanOrEqual(3);
    for (const input of ["row", "period", "phase"]) {
      expect(new Set(fish.map((node) => node.values?.[input])).size, input).toBe(fish.length);
    }
  });

  test("turns every fish sprite with the back output of its swim", () => {
    const fish = group("fish");
    const swim = fish.nodes.find((node) => node.type === "pingpong");
    const layers = fish.nodes.filter((node) => node.type === "spriteLayer");
    expect(layers.length).toBeGreaterThanOrEqual(3);
    for (const layer of layers) {
      expect(
        fish.edges.some(
          (edge) =>
            edge.from.node === swim?.id &&
            edge.from.port === "back" &&
            edge.to.node === layer.id &&
            edge.to.port === "flip",
        ),
        layer.id,
      ).toBe(true);
    }
  });

  test("has a school, swaying kelp, rising bubbles and water filled per cell", () => {
    expect(uses("school").length).toBeGreaterThanOrEqual(1);
    expect(group("kelp").nodes.some((node) => node.type === "wave")).toBe(true);
    expect(
      group("bubbles").nodes.some(
        (node) => node.type === "particles" && node.values?.kind === "rise",
      ),
    ).toBe(true);
    const water = group("water");
    expect(water.nodes.some((node) => node.type === "fill")).toBe(true);
    expect(water.edges.some((edge) => edge.from.node === "cell" && edge.from.port === "v")).toBe(
      true,
    );
  });

  test.each([
    [20, 10],
    [80, 24],
    [240, 67],
    [409, 116],
  ])(
    "fills a %ix%i grid with valid cells for six seconds",
    (cols, rows) => {
      const grid = run({ cols, rows }, { bubbles: 3, speed: 3 }, 6);
      const invalid: number[] = [];
      for (let i = 0; i < cols * rows; i++) {
        const char = grid.chars[i] ?? 0;
        const fg = grid.fg[i] ?? -1;
        const bg = grid.bg[i] ?? -1;
        if (char < SPACE || char > 0xffff || fg > 0xffffff || bg > 0xffffff) invalid.push(i);
      }
      expect(invalid).toEqual([]);
    },
    20_000,
  );

  test.each([
    [20, 10],
    [80, 24],
    [409, 116],
  ])("draws the same %ix%i cells as the reference compile of its graph", (cols, rows) => {
    const variants: Partial<ParamValues>[] = [
      {},
      { bubbles: 3, speed: 3 },
      { bubbles: 0, speed: 0.2, water: 0x7a0e4a },
    ];
    for (const overrides of variants) {
      const params = { ...resolveParams(manifest, {}), ...overrides };
      for (const frame of [0, 1, 120, 360, 2000]) {
        const actual = drawFrame(scene, { cols, rows }, params, frame);
        const expected = drawFrame(reference, { cols, rows }, params, frame);
        expect(
          differingCells(actual, expected),
          `${JSON.stringify(overrides)} frame ${frame}`,
        ).toEqual([]);
      }
    }
  });

  test("every fish species swims into view within twenty seconds", { timeout: 30_000 }, () => {
    const wanted = new Map(
      ["ember", "azure", "angel"].map((name) => [dominantColor(spriteTable[name]), name]),
    );
    const seen = new Set<string>();
    run({ cols: 240, rows: 67 }, {}, 20, (grid) => {
      for (const color of grid.fg) {
        const name = wanted.get(color);
        if (name) seen.add(name);
      }
    });
    expect([...seen].sort()).toEqual(["angel", "azure", "ember"]);
  });

  test("the bubbles parameter turns the bubbles off and on", () => {
    const bubbleCells = (bubbles: number) => {
      let count = 0;
      run({ cols: 240, rows: 67 }, { bubbles }, 4, (grid) => {
        grid.chars.forEach((char, index) => {
          if (BUBBLE_GLYPHS.has(char) && grid.fg[index] === BUBBLE_COLOR) count++;
        });
      });
      return count;
    };
    expect(bubbleCells(0)).toBe(0);
    expect(bubbleCells(3)).toBeGreaterThan(bubbleCells(1));
  });

  test("the water parameter tints the water", () => {
    const topColor = (water: number) => run({ cols: 240, rows: 67 }, { water }, 0).bg[360];
    expect(topColor(0x0e4a7a)).not.toBe(topColor(0x7a0e4a));
  });

  test("stays far below the 256 KB graph limit", () => {
    expect(statSync(join(FOLDER, "graph.json")).size).toBeLessThan(128 * 1024);
  });
});
