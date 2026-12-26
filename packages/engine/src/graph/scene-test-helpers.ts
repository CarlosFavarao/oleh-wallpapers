import { assert } from "vitest";
import { createGridBuffers, type GridBuffers } from "../grid-buffers";
import type { Manifest } from "../manifest/manifest";
import { ColorResolver } from "../runtime/color-resolver";
import { createContext, freezeSprites } from "../runtime/context";
import { GridCanvas } from "../runtime/grid-canvas";
import type { GridApi, Sprite, WallpaperContext } from "../runtime/wallpaper-types";
import { parseSprite } from "../sprite/sprite";
import { compileGraph } from "./compile-graph";
import { loadExport, manifestWith } from "./compile-test-helpers";
import { type Graph, parseGraph } from "./graph";

export type FrameFunction = (ctx: WallpaperContext, state: unknown, grid: GridApi) => unknown;
export type NodeSpecEntry = {
  readonly type: string;
  readonly values?: Record<string, unknown>;
};
export type Link = readonly [from: string, to: string];

export const DEFAULT_FG = 0xffffff;
export const DEFAULT_BG = 0x000000;
export const FPS = 30;

const ORIGIN = { x: 0, y: 0 };

function endpoint(reference: string): { node: string; port: string } {
  const [node = "", port = ""] = reference.split(".");
  return { node, port };
}

export function sceneGraph(
  nodes: Record<string, NodeSpecEntry>,
  links: readonly Link[],
  graphVersion: 1 | 2 = 2,
): Graph {
  const result = parseGraph({
    graphVersion,
    nodes: Object.entries(nodes).map(([id, entry]) => ({
      id,
      type: entry.type,
      position: ORIGIN,
      ...(entry.values ? { values: entry.values } : {}),
    })),
    edges: links.map(([from, to]) => ({ from: endpoint(from), to: endpoint(to) })),
  });
  assert(result.ok, `the graph must parse: ${JSON.stringify(!result.ok && result.error)}`);
  return result.value;
}

export function compileScene(
  graph: Graph,
  spriteNames: readonly string[] = [],
  manifest: Manifest = manifestWith(),
): string {
  const result = compileGraph(graph, manifest, spriteNames);
  assert(result.ok, `the scene must compile: ${JSON.stringify(!result.ok && result.error)}`);
  return result.value;
}

export function makeSprite(name: string, file: object): Sprite {
  const parsed = parseSprite(name, { spriteVersion: 1, ...file });
  assert(parsed.ok, `sprite ${name} should be valid`);
  return parsed.value;
}

export type Shape = { cols: number; rows: number };

export type FrameOptions = {
  time?: number;
  shape?: Shape;
  sprites?: readonly Sprite[];
};

const NO_SHAPE: Shape = { cols: 40, rows: 12 };

export function emptyBuffers(shape: Shape): GridBuffers {
  const buffers = createGridBuffers(shape);
  buffers.chars.fill(0x20);
  buffers.fg.fill(DEFAULT_FG);
  buffers.bg.fill(DEFAULT_BG);
  return buffers;
}

export function makeFrameContext(
  frame: number,
  { time = frame / FPS, shape = NO_SHAPE, sprites = [] }: FrameOptions = {},
): WallpaperContext {
  return createContext(
    {
      time,
      dt: 1 / FPS,
      frame,
      cols: shape.cols,
      rows: shape.rows,
      aspect: 0.5,
      params: {},
      sprites: freezeSprites(sprites),
    },
    Math.random,
  );
}

export function drawFrame(
  frame: FrameFunction,
  index: number,
  options: FrameOptions = {},
): { buffers: GridBuffers; result: unknown; warnings: string[] } {
  const buffers = emptyBuffers(options.shape ?? NO_SHAPE);
  const colors = new ColorResolver();
  const ctx = makeFrameContext(index, options);
  const grid = new GridCanvas(
    buffers,
    { fg: DEFAULT_FG, bg: DEFAULT_BG },
    colors,
    ctx.sprites,
    () => {},
  );
  const result = frame(ctx, undefined, grid);
  return { buffers, result, warnings: colors.drainWarnings() };
}

export async function loadFrame(code: string): Promise<FrameFunction> {
  return (await loadExport(code, "frame")) as FrameFunction;
}

export function snapshot(buffers: GridBuffers) {
  return {
    chars: [...buffers.chars],
    fg: [...buffers.fg],
    bg: [...buffers.bg],
  };
}

export function rowsOf(buffers: GridBuffers): string[] {
  return Array.from({ length: buffers.rows }, (_, y) =>
    Array.from({ length: buffers.cols }, (_, x) =>
      String.fromCodePoint(buffers.chars[y * buffers.cols + x] ?? 0x20),
    ).join(""),
  );
}

const LAST_BRACE = /\n\}\n$/;

export function probeFrame(code: string, identifier: string): string {
  assert(LAST_BRACE.test(code), "the module must end with the frame function");
  return code.replace(LAST_BRACE, `\n  return ${identifier};\n}\n`);
}
