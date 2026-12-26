type WallpaperContext = {
  readonly time: number;
  readonly dt: number;
  readonly frame: number;
  readonly cols: number;
  readonly rows: number;
  readonly aspect: number;
  readonly params: Params;
  readonly random: () => number;
  readonly rgb: (r: number, g: number, b: number) => number;
  readonly hsl: (h: number, s: number, l: number) => number;
  readonly input: Readonly<Record<string, never>>;
  readonly sprites: Readonly<Record<string, Sprite>>;
};

type Cell = {
  x: number;
  y: number;
  u: number;
  v: number;
  index: number;
};

type Grid = {
  set(x: number, y: number, char: string, fg?: ColorInput, bg?: ColorInput): void;
  get(x: number, y: number): GridCell | null;
  text(x: number, y: number, text: string, fg?: ColorInput, bg?: ColorInput): void;
  fill(char: string, fg?: ColorInput, bg?: ColorInput): void;
  sprite(sprite: Sprite | string, x: number, y: number, options?: SpriteOptions): void;
  keep(): void;
  readonly chars: Uint32Array;
  readonly fg: Uint32Array;
  readonly bg: Uint32Array;
};

type GridCell = { char: string; fg: number; bg: number };

type Sprite = {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly chars: Uint32Array;
  readonly fg: Int32Array;
  readonly bg: Int32Array;
};

type SpriteOptions = {
  flip?: boolean;
  tint?: ColorInput;
};

type ColorInput = number | string;

type CellValue = string | { char: string; fg?: ColorInput; bg?: ColorInput } | null | undefined;

interface Params {
  readonly [key: string]: unknown;
}
