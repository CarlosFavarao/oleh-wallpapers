import type { GridBuffers } from "../grid-buffers";
import type { ColorResolver } from "./color-resolver";
import type { CellFunction } from "./wallpaper-module";
import type { CellInfo, WallpaperContext } from "./wallpaper-types";

const SPACE = 0x20;

const ACCEPTED_RETURNS =
  "main must return a string, an object { char, fg?, bg? }, null or undefined";

export type DefaultColors = { fg: number; bg: number };

export function createCellInfo(): CellInfo {
  return { x: 0, y: 0, u: 0, v: 0, index: 0 };
}

function describeValue(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "an array";
  if (typeof value === "object") {
    return "char" in value ? "an object whose char is not a string" : "an object without char";
  }
  return `a ${typeof value}`;
}

function firstCodePoint(text: string): number {
  return text.codePointAt(0) ?? SPACE;
}

function writeResult(
  result: unknown,
  index: number,
  buffers: GridBuffers,
  defaults: DefaultColors,
  colors: ColorResolver,
) {
  if (typeof result === "string") {
    buffers.chars[index] = firstCodePoint(result);
    buffers.fg[index] = defaults.fg;
    buffers.bg[index] = defaults.bg;
    return;
  }
  if (result === null || result === undefined) {
    buffers.chars[index] = SPACE;
    buffers.fg[index] = defaults.fg;
    buffers.bg[index] = defaults.bg;
    return;
  }
  if (typeof result === "object" && "char" in result && typeof result.char === "string") {
    buffers.chars[index] = firstCodePoint(result.char);
    buffers.fg[index] = colors.resolve("fg" in result ? result.fg : undefined, defaults.fg);
    buffers.bg[index] = colors.resolve("bg" in result ? result.bg : undefined, defaults.bg);
    return;
  }
  throw new TypeError(`${ACCEPTED_RETURNS}, got ${describeValue(result)}`);
}

export function drawCells(
  main: CellFunction,
  cell: CellInfo,
  ctx: WallpaperContext,
  state: unknown,
  buffers: GridBuffers,
  defaults: DefaultColors,
  colors: ColorResolver,
) {
  const { cols, rows } = buffers;
  const lastCol = cols - 1;
  const lastRow = rows - 1;
  let index = 0;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cell.x = x;
      cell.y = y;
      cell.v = lastRow === 0 ? 0 : y / lastRow;
      cell.u = lastCol === 0 ? 0 : x / lastCol;
      cell.index = index;
      writeResult(main(cell, ctx, state), index, buffers, defaults, colors);
      index++;
    }
  }
}
