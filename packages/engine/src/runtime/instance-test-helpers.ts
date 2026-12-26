import { Script } from "node:vm";
import { assert } from "vitest";
import { createGridBuffers, type GridBuffers } from "../grid-buffers";
import type { ParamValues } from "../manifest/manifest";
import { createWallpaperInstance, type FrameRequest, type FrameResult } from "./wallpaper-instance";
import { parseWallpaperModule, type WallpaperModule } from "./wallpaper-module";
import type { Sprite } from "./wallpaper-types";

export const MODULE_URL = "blob:http://localhost/wallpaper";
export const DEFAULT_FG = 0xc8d3e0;
export const DEFAULT_BG = 0x05070a;

type Options = { cols?: number; rows?: number; params?: ParamValues; sprites?: Sprite[] };

export function parseModule(exports: unknown): WallpaperModule {
  const result = parseWallpaperModule(exports);
  assert(result.ok, "exports should be valid");
  return result.value;
}

export function evaluateSource(source: string): unknown {
  const exports: Record<string, unknown> = {};
  new Script(`(function (exports) {${source}\n})`, { filename: MODULE_URL }).runInThisContext()(
    exports,
  );
  return exports;
}

export function createInstance(exports: unknown, options: Options = {}) {
  const module = parseModule(exports);
  const result = createWallpaperInstance(module, {
    shape: { cols: options.cols ?? 4, rows: options.rows ?? 3, aspect: 0.5 },
    colors: { fg: DEFAULT_FG, bg: DEFAULT_BG },
    params: options.params ?? {},
    sprites: options.sprites ?? [],
    moduleUrl: MODULE_URL,
  });
  return result;
}

export function createReadyInstance(exports: unknown, options: Options = {}) {
  const result = createInstance(exports, options);
  assert(result.ok, "setup should succeed");
  return result.value;
}

export function frameRequest(
  buffers: GridBuffers,
  overrides: Partial<Omit<FrameRequest, "buffers">> = {},
): FrameRequest {
  return { elapsed: 0.016, aspect: 0.5, params: {}, restart: false, buffers, ...overrides };
}

export function newBuffers(cols = 4, rows = 3): GridBuffers {
  return createGridBuffers({ cols, rows });
}

export function cellAt(buffers: GridBuffers, x: number, y: number) {
  const index = y * buffers.cols + x;
  return {
    char: String.fromCodePoint(buffers.chars[index] ?? 0),
    fg: buffers.fg[index],
    bg: buffers.bg[index],
  };
}

export function rowsOf(buffers: GridBuffers): string[] {
  return Array.from({ length: buffers.rows }, (_, y) =>
    Array.from({ length: buffers.cols }, (_, x) => cellAt(buffers, x, y).char).join(""),
  );
}

export function drawnOutcome(result: FrameResult) {
  assert(result.outcome.kind === "drawn", `expected drawn, got ${JSON.stringify(result.outcome)}`);
}
