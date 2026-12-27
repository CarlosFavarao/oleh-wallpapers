import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  type Manifest,
  type ParamValues,
  parseManifest,
  resolveParams,
} from "@oleh-wallpapers/engine";
import { assert, expect } from "vitest";
import { readJson } from "./graph-test-helpers";

export const FPS = 30;

export type Size = { cols: number; rows: number };
export type Grid = Size & { chars: Uint32Array; fg: Uint32Array; bg: Uint32Array };

type Context = Size & {
  aspect: number;
  time: number;
  dt: number;
  frame: number;
  params: ParamValues;
  random: () => number;
  sprites: Record<string, never>;
};

export type GridScene = {
  setup(ctx: Context): unknown;
  resize(ctx: Context, state: unknown): unknown;
  frame(ctx: Context, state: unknown, grid: Grid): void;
};

export async function loadGridScene(
  folder: string,
): Promise<{ manifest: Manifest; scene: GridScene }> {
  const parsed = parseManifest(readJson(join(folder, "manifest.json")));
  assert(parsed.ok, "manifest.json must parse");
  const scene: GridScene = await import(pathToFileURL(join(folder, "main.js")).href);
  return { manifest: parsed.value, scene };
}

export function createRandom(): () => number {
  let seed = 0x9e3779b9;
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createGrid({ cols, rows }: Size): Grid {
  const size = cols * rows;
  return {
    cols,
    rows,
    chars: new Uint32Array(size),
    fg: new Uint32Array(size),
    bg: new Uint32Array(size),
  };
}

function contextFor(size: Size, params: ParamValues, random: () => number, frame: number): Context {
  return {
    ...size,
    aspect: 0.5,
    time: frame / FPS,
    dt: frame === 0 ? 0 : 1 / FPS,
    frame,
    params,
    random,
    sprites: {},
  };
}

export function runScene(
  { manifest, scene }: { manifest: Manifest; scene: GridScene },
  size: Size,
  overrides: Partial<ParamValues>,
  seconds: number,
  onFrame?: (grid: Grid, time: number) => void,
): Grid {
  const params = { ...resolveParams(manifest, {}), ...overrides } as ParamValues;
  const random = createRandom();
  const state = scene.setup(contextFor(size, params, random, 0));
  const grid = createGrid(size);
  const foreground = Number.parseInt(manifest.render.foreground.slice(1), 16);
  const background = Number.parseInt(manifest.render.background.slice(1), 16);
  for (let frame = 0; frame <= seconds * FPS; frame++) {
    grid.chars.fill(32);
    grid.fg.fill(foreground);
    grid.bg.fill(background);
    scene.frame(contextFor(size, params, random, frame), state, grid);
    onFrame?.(grid, frame / FPS);
  }
  return grid;
}

export function resizeAcross(
  { manifest, scene }: { manifest: Manifest; scene: GridScene },
  sizes: readonly Size[],
): void {
  const params = resolveParams(manifest, {});
  const random = createRandom();
  const [first, ...rest] = sizes;
  assert(first, "resizeAcross needs a starting size");
  let state = scene.setup(contextFor(first, params, random, 0));
  for (const [index, size] of rest.entries()) {
    const frame = index + 1;
    state = scene.resize(contextFor(size, params, random, frame), state);
    for (let step = 0; step < 15; step++) {
      expect(() =>
        scene.frame(contextFor(size, params, random, frame + step), state, createGrid(size)),
      ).not.toThrow();
    }
  }
}

export function expectValidCells(grid: Grid): void {
  for (let i = 0; i < grid.cols * grid.rows; i++) {
    const char = grid.chars[i] ?? 0;
    expect(char >= 32 && char <= 0xffff && (char < 0xd800 || char > 0xdfff)).toBe(true);
    expect(Number.isInteger(grid.fg[i]) && (grid.fg[i] ?? -1) <= 0xffffff).toBe(true);
    expect(Number.isInteger(grid.bg[i]) && (grid.bg[i] ?? -1) <= 0xffffff).toBe(true);
  }
}

export function brightness(color: number): number {
  return (((color >> 16) & 255) + ((color >> 8) & 255) + (color & 255)) / 3;
}

export function count(grid: Grid, glyph: string): number {
  const code = glyph.codePointAt(0);
  return grid.chars.filter((char) => char === code).length;
}
