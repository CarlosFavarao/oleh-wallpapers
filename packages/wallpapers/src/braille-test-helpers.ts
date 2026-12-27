import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  type Manifest,
  type ParamValues,
  parseManifest,
  resolveParams,
} from "@oleh-wallpapers/engine";
import { assert } from "vitest";
import { readJson, SRC } from "./graph-test-helpers";

export const BRAILLE = 0x2800;
export const FPS = 30;

export type Size = { cols: number; rows: number };
export type Frame = Size & { chars: Uint32Array; fg: Uint32Array; bg: Uint32Array };

type CellResult = { char: string; fg: number; bg: number };
type CellScene = {
  setup: (ctx: object) => unknown;
  resize: (ctx: object, state: unknown) => unknown;
  main: (cell: object, ctx: object, state: unknown) => CellResult;
};

export type BrailleWallpaper = { manifest: Manifest; scene: CellScene };

export async function loadWallpaper(folder: string): Promise<BrailleWallpaper> {
  const parsed = parseManifest(readJson(join(SRC, folder, "manifest.json")));
  assert(parsed.ok, `${folder}/manifest.json must parse`);
  const scene: CellScene = await import(pathToFileURL(join(SRC, folder, "main.js")).href);
  return { manifest: parsed.value, scene };
}

function rgb(r: number, g: number, b: number): number {
  const byte = (value: number) => Math.max(0, Math.min(255, Math.round(value)));
  return (byte(r) << 16) | (byte(g) << 8) | byte(b);
}

function hsl(h: number, s: number, l: number): number {
  const channel = (n: number) => {
    const k = (n + (((h % 360) + 360) % 360) / 30) % 12;
    return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return rgb(channel(0), channel(8), channel(4));
}

function context(size: Size, frame: number, params: ParamValues) {
  return {
    ...size,
    aspect: 0.5,
    time: frame / FPS,
    dt: frame === 0 ? 0 : 1 / FPS,
    frame,
    params,
    random: Math.random,
    rgb,
    hsl,
    sprites: {},
    input: {},
  };
}

export function drawCells(
  { scene }: BrailleWallpaper,
  ctx: ReturnType<typeof context>,
  state: unknown,
): Frame {
  const { cols, rows } = ctx;
  const frame: Frame = {
    cols,
    rows,
    chars: new Uint32Array(cols * rows),
    fg: new Uint32Array(cols * rows),
    bg: new Uint32Array(cols * rows),
  };
  const cell = { x: 0, y: 0, u: 0, v: 0, index: 0 };
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const index = y * cols + x;
      cell.x = x;
      cell.y = y;
      cell.index = index;
      cell.u = x / (cols - 1);
      cell.v = y / (rows - 1);
      const result = scene.main(cell, ctx, state);
      if (result.char.length !== 1) throw new Error(`cell ${index} returned "${result.char}"`);
      frame.chars[index] = result.char.codePointAt(0) ?? 0;
      frame.fg[index] = result.fg;
      frame.bg[index] = result.bg;
    }
  }
  return frame;
}

export type RunPlan = {
  readonly switchAt?: { readonly frame: number; readonly params: ParamValues };
  readonly resizeAt?: number;
};

export function run(
  wallpaper: BrailleWallpaper,
  size: Size,
  overrides: ParamValues,
  seconds: number,
  { switchAt, resizeAt }: RunPlan = {},
): Frame {
  const defaults = { ...resolveParams(wallpaper.manifest, {}), ...overrides };
  const switched = { ...defaults, ...switchAt?.params };
  let state = wallpaper.scene.setup(context(size, 0, defaults));
  let last: Frame | null = null;
  for (let frame = 0; frame <= Math.round(seconds * FPS); frame++) {
    const params = switchAt && frame >= switchAt.frame ? switched : defaults;
    if (frame === resizeAt) state = wallpaper.scene.resize(context(size, frame, params), state);
    last = drawCells(wallpaper, context(size, frame, params), state);
  }
  assert(last);
  return last;
}

export function resizeMidway(wallpaper: BrailleWallpaper, sizes: readonly Size[]): Frame[] {
  const params = resolveParams(wallpaper.manifest, {});
  const [first] = sizes;
  assert(first);
  let state = wallpaper.scene.setup(context(first, 0, params));
  return sizes.map((size, frame) => {
    state = wallpaper.scene.resize(context(size, frame + 1, params), state);
    return drawCells(wallpaper, context(size, frame + 1, params), state);
  });
}

export function isValidCell(frame: Frame, index: number): boolean {
  const char = frame.chars[index] ?? 0;
  const fg = frame.fg[index] ?? -1;
  const bg = frame.bg[index] ?? -1;
  return (
    char >= BRAILLE &&
    char <= BRAILLE + 0xff &&
    Number.isInteger(fg) &&
    fg >= 0 &&
    fg <= 0xffffff &&
    Number.isInteger(bg) &&
    bg >= 0 &&
    bg <= 0xffffff
  );
}

export function litDots(frame: Frame): number {
  return frame.chars.reduce((sum, char) => sum + dotsIn(char), 0);
}

export function luminance(color: number): number {
  return 0.2126 * ((color >> 16) & 255) + 0.7152 * ((color >> 8) & 255) + 0.0722 * (color & 255);
}

export const SIZES: readonly [number, number][] = [
  [20, 10],
  [21, 11],
  [37, 13],
  [80, 24],
  [240, 67],
  [400, 135],
];

export function dotsIn(char: number): number {
  let dots = 0;
  for (let bits = char - BRAILLE; bits > 0; bits &= bits - 1) dots++;
  return dots;
}

export function changedFraction(before: Frame, after: Frame): number {
  return before.chars.filter((char, i) => char !== after.chars[i]).length / before.chars.length;
}
