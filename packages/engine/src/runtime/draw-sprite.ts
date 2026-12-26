import { spriteTables } from "../graph/sprite-art";
import type { GridBuffers } from "../grid-buffers";
import { TRANSPARENT } from "../sprite/sprite";
import type { DefaultColors } from "./draw-cells";
import type { Sprite } from "./wallpaper-types";

const SPACE = 0x20;
const FIRST_PRINTABLE = 0x21;
const LAST_PRINTABLE = 0x7e;
const ASCII_SIZE = 0x80;

function buildMirrorTable(): Uint32Array {
  const table = Uint32Array.from({ length: ASCII_SIZE }, (_, codePoint) => codePoint);
  for (let codePoint = FIRST_PRINTABLE; codePoint <= LAST_PRINTABLE; codePoint++) {
    const mirrored = spriteTables(String.fromCodePoint(codePoint)).mirrored[0]?.[0];
    table[codePoint] = mirrored?.codePointAt(0) ?? codePoint;
  }
  return table;
}

const MIRROR = buildMirrorTable();

function mirrorOf(codePoint: number): number {
  return codePoint < ASCII_SIZE ? (MIRROR[codePoint] ?? codePoint) : codePoint;
}

function describeArgument(value: unknown): string {
  return value === null ? "null" : typeof value;
}

function isSprite(value: unknown): value is Sprite {
  if (typeof value !== "object" || value === null) return false;
  const { width, height, chars, fg, bg } = value as Record<string, unknown>;
  if (!Number.isInteger(width) || !Number.isInteger(height)) return false;
  const size = (width as number) * (height as number);
  return (
    chars instanceof Uint32Array &&
    fg instanceof Int32Array &&
    bg instanceof Int32Array &&
    chars.length === size &&
    fg.length === size &&
    bg.length === size
  );
}

export function requireSprite(value: unknown): Sprite {
  if (!isSprite(value)) {
    throw new TypeError(
      `sprite must be an entry of ctx.sprites or a sprite name, got ${describeArgument(value)}`,
    );
  }
  return value;
}

export type SpritePlacement = { x: number; y: number; flip: boolean; tint: number | null };

export function drawSprite(
  buffers: GridBuffers,
  defaults: DefaultColors,
  sprite: Sprite,
  { x, y, flip, tint }: SpritePlacement,
) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const originX = Math.floor(x);
  const originY = Math.floor(y);
  const { width, height, chars, fg, bg } = sprite;
  const firstColumn = Math.max(0, -originX);
  const lastColumn = Math.min(width, buffers.cols - originX);
  const firstRow = Math.max(0, -originY);
  const lastRow = Math.min(height, buffers.rows - originY);

  for (let row = firstRow; row < lastRow; row++) {
    for (let column = firstColumn; column < lastColumn; column++) {
      const source = row * width + (flip ? width - 1 - column : column);
      const char = chars[source] ?? SPACE;
      const background = bg[source] ?? TRANSPARENT;
      if (char === SPACE && background === TRANSPARENT) continue;
      const target = (originY + row) * buffers.cols + originX + column;
      const foreground = fg[source] ?? TRANSPARENT;
      buffers.chars[target] = flip ? mirrorOf(char) : char;
      buffers.fg[target] =
        tint !== null && char !== SPACE
          ? tint
          : foreground === TRANSPARENT
            ? defaults.fg
            : foreground;
      if (background !== TRANSPARENT) buffers.bg[target] = background;
    }
  }
}
