import type { GridBuffers } from "../grid-buffers";
import type { ColorResolver } from "./color-resolver";
import type { DefaultColors } from "./draw-cells";
import { drawSprite, requireSprite } from "./draw-sprite";
import type { ColorInput, GridApi, GridCell, Sprite, SpriteOptions } from "./wallpaper-types";

const SPACE = 0x20;
const REPLACEMENT_CHAR = "?";
const MAX_CODE_POINT = 0x10ffff;
const FIRST_SURROGATE = 0xd800;
const LAST_SURROGATE = 0xdfff;
const MAX_QUOTED_NAME = 40;

export function clearGrid(buffers: GridBuffers, defaults: DefaultColors) {
  buffers.chars.fill(SPACE);
  buffers.fg.fill(defaults.fg);
  buffers.bg.fill(defaults.bg);
}

function toCodePoint(char: unknown): number {
  if (typeof char !== "string") {
    throw new TypeError(`char must be a string, got ${char === null ? "null" : typeof char}`);
  }
  return char.codePointAt(0) ?? SPACE;
}

function isValidCodePoint(codePoint: number): boolean {
  return codePoint <= MAX_CODE_POINT && (codePoint < FIRST_SURROGATE || codePoint > LAST_SURROGATE);
}

export class GridCanvas implements GridApi {
  readonly chars: Uint32Array;
  readonly fg: Uint32Array;
  readonly bg: Uint32Array;
  readonly #cols: number;
  readonly #rows: number;
  readonly #defaults: DefaultColors;
  readonly #colors: ColorResolver;
  readonly #sprites: Readonly<Record<string, Sprite>>;
  readonly #buffers: GridBuffers;
  readonly #onKeep: () => void;

  constructor(
    buffers: GridBuffers,
    defaults: DefaultColors,
    colors: ColorResolver,
    sprites: Readonly<Record<string, Sprite>>,
    onKeep: () => void,
  ) {
    this.#buffers = buffers;
    this.#sprites = sprites;
    this.chars = buffers.chars;
    this.fg = buffers.fg;
    this.bg = buffers.bg;
    this.#cols = buffers.cols;
    this.#rows = buffers.rows;
    this.#defaults = defaults;
    this.#colors = colors;
    this.#onKeep = onKeep;
  }

  keep(): void {
    this.#onKeep();
  }

  set(x: number, y: number, char: string, fg?: ColorInput, bg?: ColorInput): void {
    const codePoint = toCodePoint(char);
    const fgColor = this.#colors.resolve(fg, this.#defaults.fg);
    const bgColor = this.#colors.resolve(bg, this.#defaults.bg);
    const column = Math.trunc(x);
    const row = Math.trunc(y);
    if (!this.#contains(column, row)) return;
    this.#write(row * this.#cols + column, codePoint, fgColor, bgColor);
  }

  get(x: number, y: number): GridCell | null {
    const column = Math.trunc(x);
    const row = Math.trunc(y);
    if (!this.#contains(column, row)) return null;
    const index = row * this.#cols + column;
    const codePoint = this.chars[index] ?? SPACE;
    return {
      char: isValidCodePoint(codePoint) ? String.fromCodePoint(codePoint) : REPLACEMENT_CHAR,
      fg: this.fg[index] ?? this.#defaults.fg,
      bg: this.bg[index] ?? this.#defaults.bg,
    };
  }

  text(x: number, y: number, text: string, fg?: ColorInput, bg?: ColorInput): void {
    if (typeof text !== "string") {
      throw new TypeError(`text must be a string, got ${text === null ? "null" : typeof text}`);
    }
    const fgColor = this.#colors.resolve(fg, this.#defaults.fg);
    const bgColor = this.#colors.resolve(bg, this.#defaults.bg);
    const row = Math.trunc(y);
    let column = Math.trunc(x);
    if (Number.isNaN(column) || !(row >= 0 && row < this.#rows)) return;
    for (const char of text) {
      if (column >= this.#cols) return;
      if (column >= 0) {
        this.#write(row * this.#cols + column, char.codePointAt(0) ?? SPACE, fgColor, bgColor);
      }
      column++;
    }
  }

  sprite(sprite: Sprite | string, x: number, y: number, options?: SpriteOptions): void {
    const resolved = typeof sprite === "string" ? this.#named(sprite) : requireSprite(sprite);
    if (resolved === null) return;
    const tint = options?.tint;
    drawSprite(this.#buffers, this.#defaults, resolved, {
      x,
      y,
      flip: options?.flip === true,
      tint: tint === undefined ? null : this.#colors.resolve(tint, this.#defaults.fg),
    });
  }

  fill(char: string, fg?: ColorInput, bg?: ColorInput): void {
    const codePoint = toCodePoint(char);
    this.chars.fill(codePoint);
    this.fg.fill(this.#colors.resolve(fg, this.#defaults.fg));
    this.bg.fill(this.#colors.resolve(bg, this.#defaults.bg));
  }

  #named(name: string): Sprite | null {
    const found = Object.hasOwn(this.#sprites, name) ? this.#sprites[name] : undefined;
    if (found === undefined) {
      this.#colors.warnOnce(
        `sprite:${name}`,
        `Unknown sprite "${name.slice(0, MAX_QUOTED_NAME)}": nothing was drawn. Add it to sprites/ in the package`,
      );
      return null;
    }
    return found;
  }

  #contains(column: number, row: number): boolean {
    return column >= 0 && column < this.#cols && row >= 0 && row < this.#rows;
  }

  #write(index: number, codePoint: number, fg: number, bg: number) {
    this.chars[index] = codePoint;
    this.fg[index] = fg;
    this.bg[index] = bg;
  }
}
