import { err, ok, type Result } from "../result";
import type { CellInfo, GridApi, WallpaperContext } from "./wallpaper-types";

export type SetupFunction = (ctx: WallpaperContext) => unknown;
export type ResizeFunction = (ctx: WallpaperContext, state: unknown) => unknown;
export type CellFunction = (cell: CellInfo, ctx: WallpaperContext, state: unknown) => unknown;
export type FrameFunction = (ctx: WallpaperContext, state: unknown, grid: GridApi) => unknown;

type Lifecycle = { setup: SetupFunction | undefined; resize: ResizeFunction | undefined };

export type WallpaperModule = Lifecycle &
  ({ mode: "cell"; main: CellFunction } | { mode: "grid"; frame: FrameFunction });

function isFunction<F extends (...args: never[]) => unknown>(value: unknown): value is F {
  return typeof value === "function";
}

function readExport(exports: object, name: string): unknown {
  return Reflect.get(exports, name);
}

function describeType(value: unknown): string {
  return value === null ? "null" : typeof value;
}

function readOptionalFunction<F extends (...args: never[]) => unknown>(
  exports: object,
  name: string,
): Result<F | undefined, string> {
  const value = readExport(exports, name);
  if (value === undefined) return ok(undefined);
  if (!isFunction<F>(value)) {
    return err(`Export "${name}" must be a function, got ${describeType(value)}`);
  }
  return ok(value);
}

export function parseWallpaperModule(exports: unknown): Result<WallpaperModule, string> {
  if (typeof exports !== "object" || exports === null) {
    return err("main.js must be an ES module that exports main or frame");
  }

  const main = readExport(exports, "main");
  const frame = readExport(exports, "frame");
  if (main !== undefined && frame !== undefined) {
    return err('main.js exports both "main" and "frame". Export exactly one of them');
  }
  if (main === undefined && frame === undefined) {
    return err(
      'main.js must export a "main" function (cell mode) or a "frame" function (grid mode)',
    );
  }

  const setup = readOptionalFunction<SetupFunction>(exports, "setup");
  if (!setup.ok) return setup;
  const resize = readOptionalFunction<ResizeFunction>(exports, "resize");
  if (!resize.ok) return resize;
  const lifecycle = { setup: setup.value, resize: resize.value };

  if (main !== undefined) {
    if (!isFunction<CellFunction>(main)) {
      return err(`Export "main" must be a function, got ${describeType(main)}`);
    }
    return ok({ ...lifecycle, mode: "cell", main });
  }
  if (!isFunction<FrameFunction>(frame)) {
    return err(`Export "frame" must be a function, got ${describeType(frame)}`);
  }
  return ok({ ...lifecycle, mode: "grid", frame });
}
