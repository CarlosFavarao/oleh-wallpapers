import type { ParamValues } from "../manifest/manifest";
import type { Sprite, WallpaperContext } from "./wallpaper-types";

const RANDOM_SEED = 0x9e3779b9;
const MAX_DT = 0.1;

export type Random = { next: () => number; reset: () => void };

export function createRandom(): Random {
  let state = RANDOM_SEED;
  return {
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), state | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    reset() {
      state = RANDOM_SEED;
    },
  };
}

function toChannel(value: number): number {
  const rounded = Math.round(value);
  if (Number.isNaN(rounded)) return 0;
  return Math.min(255, Math.max(0, rounded));
}

export function rgb(r: number, g: number, b: number): number {
  return (toChannel(r) << 16) | (toChannel(g) << 8) | toChannel(b);
}

function toUnit(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function hslChannel(offset: number, hue: number, amount: number, lightness: number): number {
  const k = (offset + hue) % 12;
  return 255 * (lightness - amount * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
}

export function hsl(h: number, s: number, l: number): number {
  const hue = (((h % 360) + 360) % 360 || 0) / 30;
  const saturation = toUnit(s);
  const lightness = toUnit(l);
  const amount = saturation * Math.min(lightness, 1 - lightness);
  return rgb(
    hslChannel(0, hue, amount, lightness),
    hslChannel(8, hue, amount, lightness),
    hslChannel(4, hue, amount, lightness),
  );
}

export function clampDt(elapsed: number): number {
  return Math.min(elapsed, MAX_DT);
}

export type ContextValues = {
  time: number;
  dt: number;
  frame: number;
  cols: number;
  rows: number;
  aspect: number;
  params: ParamValues;
  sprites?: Readonly<Record<string, Sprite>>;
};

export function freezeSprites(sprites: readonly Sprite[]): Readonly<Record<string, Sprite>> {
  return Object.freeze(
    Object.fromEntries(sprites.map((sprite) => [sprite.name, Object.freeze({ ...sprite })])),
  );
}

const NO_SPRITES = freezeSprites([]);

export function createContext(values: ContextValues, random: () => number): WallpaperContext {
  return Object.freeze({
    time: values.time,
    dt: values.dt,
    frame: values.frame,
    cols: values.cols,
    rows: values.rows,
    aspect: values.aspect,
    params: Object.freeze({ ...values.params }),
    random,
    rgb,
    hsl,
    input: Object.freeze({}),
    sprites: values.sprites ?? NO_SPRITES,
  });
}
