import { renderableChar } from "../renderer/renderable-char";
import { err, ok, type Result } from "../result";
import {
  encodeSprite,
  MAX_SPRITE_HEIGHT,
  MAX_SPRITE_WIDTH,
  type Sprite,
  type SpriteFile,
  TRANSPARENT,
} from "./sprite";

export type RgbaImage = { width: number; height: number; data: Uint8ClampedArray };

export type ConvertOptions = {
  columns: number;
  mode: "blocks" | "ascii";
  ramp?: string;
  alphaThreshold?: number;
  cellAspect?: number;
};

export type ConvertError = { path: string; message: string };

export type ConvertedSprite = {
  file: SpriteFile;
  columns: number;
  columnsReduced: boolean;
};

export const DEFAULT_RAMP = " .:-=+*#%@";
export const DEFAULT_ALPHA_THRESHOLD = 128;
export const DEFAULT_CELL_ASPECT = 0.5;

const UPPER_HALF = 0x2580;
const LOWER_HALF = 0x2584;
const SPACE = 0x20;
const CHANNEL_MAX = 255;

type Samples = { r: Float64Array; g: Float64Array; b: Float64Array; alpha: Float64Array };

function validate(image: RgbaImage, options: ConvertOptions, rampPoints: number[]): ConvertError[] {
  const errors: ConvertError[] = [];
  const { width, height, data } = image;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    errors.push({ path: "image", message: "must have a positive integer width and height" });
  } else if (data.length !== width * height * 4) {
    errors.push({
      path: "image.data",
      message: `must have ${width * height * 4} bytes, got ${data.length}`,
    });
  }
  const { columns } = options;
  if (!Number.isInteger(columns) || columns < 1 || columns > MAX_SPRITE_WIDTH) {
    errors.push({ path: "columns", message: `must be an integer from 1 to ${MAX_SPRITE_WIDTH}` });
  }
  if (options.mode === "ascii") {
    if (rampPoints.length === 0) {
      errors.push({ path: "ramp", message: "must not be empty" });
    }
    const bad = rampPoints.find((point) => renderableChar(point) !== point);
    if (bad !== undefined) {
      errors.push({
        path: "ramp",
        message: `U+${bad.toString(16).toUpperCase().padStart(4, "0")} is not a printable single-width character`,
      });
    }
  }
  const { cellAspect, alphaThreshold } = options;
  if (cellAspect !== undefined && !(Number.isFinite(cellAspect) && cellAspect > 0)) {
    errors.push({ path: "cellAspect", message: "must be a positive number" });
  }
  if (
    alphaThreshold !== undefined &&
    !(Number.isFinite(alphaThreshold) && alphaThreshold >= 0 && alphaThreshold <= CHANNEL_MAX)
  ) {
    errors.push({ path: "alphaThreshold", message: `must be a number from 0 to ${CHANNEL_MAX}` });
  }
  return errors;
}

function rowsFor(columns: number, imageAspect: number, cellAspect: number): number {
  return Math.max(1, Math.round(columns * cellAspect * imageAspect));
}

function fitSize(
  columns: number,
  image: RgbaImage,
  cellAspect: number,
): { columns: number; rows: number } {
  const imageAspect = image.height / image.width;
  let fitted = columns;
  let rows = rowsFor(fitted, imageAspect, cellAspect);
  if (rows > MAX_SPRITE_HEIGHT) {
    fitted = Math.max(1, Math.floor(MAX_SPRITE_HEIGHT / (cellAspect * imageAspect)));
    rows = rowsFor(fitted, imageAspect, cellAspect);
    while (rows > MAX_SPRITE_HEIGHT && fitted > 1) {
      fitted -= 1;
      rows = rowsFor(fitted, imageAspect, cellAspect);
    }
    rows = Math.min(rows, MAX_SPRITE_HEIGHT);
  }
  return { columns: fitted, rows };
}

function boxFilter(image: RgbaImage, columns: number, sampleRows: number): Samples {
  const { width, height, data } = image;
  const count = columns * sampleRows;
  const r = new Float64Array(count);
  const g = new Float64Array(count);
  const b = new Float64Array(count);
  const alpha = new Float64Array(count);
  const stepX = width / columns;
  const stepY = height / sampleRows;
  const weightX = new Float64Array(width + 1);

  for (let sy = 0; sy < sampleRows; sy++) {
    const y0 = sy * stepY;
    const y1 = (sy + 1) * stepY;
    for (let sx = 0; sx < columns; sx++) {
      const x0 = sx * stepX;
      const x1 = (sx + 1) * stepX;
      const xFirst = Math.floor(x0);
      const xLast = Math.min(width, Math.ceil(x1));
      for (let x = xFirst; x < xLast; x++) {
        weightX[x] = Math.min(x + 1, x1) - Math.max(x, x0);
      }
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumA = 0;
      for (let y = Math.floor(y0); y < Math.min(height, Math.ceil(y1)); y++) {
        const weightY = Math.min(y + 1, y1) - Math.max(y, y0);
        const row = y * width;
        for (let x = xFirst; x < xLast; x++) {
          const at = (row + x) * 4;
          const a = (data[at + 3] ?? 0) * weightY * (weightX[x] ?? 0);
          sumA += a;
          sumR += (data[at] ?? 0) * a;
          sumG += (data[at + 1] ?? 0) * a;
          sumB += (data[at + 2] ?? 0) * a;
        }
      }
      const index = sy * columns + sx;
      const area = stepX * stepY;
      alpha[index] = sumA / area;
      if (sumA > 0) {
        r[index] = sumR / sumA;
        g[index] = sumG / sumA;
        b[index] = sumB / sumA;
      }
    }
  }
  return { r, g, b, alpha };
}

function packColor(samples: Samples, index: number): number {
  const channel = (values: Float64Array) => Math.round(values[index] ?? 0);
  return (channel(samples.r) << 16) | (channel(samples.g) << 8) | channel(samples.b);
}

function luminance(samples: Samples, index: number): number {
  const r = samples.r[index] ?? 0;
  const g = samples.g[index] ?? 0;
  const b = samples.b[index] ?? 0;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / CHANNEL_MAX;
}

function isVisible(alpha: number, threshold: number): boolean {
  return alpha > 0 && alpha >= threshold;
}

type Cells = { chars: Uint32Array; fg: Int32Array; bg: Int32Array };

function emptyCells(count: number): Cells {
  return {
    chars: new Uint32Array(count).fill(SPACE),
    fg: new Int32Array(count).fill(TRANSPARENT),
    bg: new Int32Array(count).fill(TRANSPARENT),
  };
}

function blockCells(samples: Samples, columns: number, rows: number, threshold: number): Cells {
  const cells = emptyCells(columns * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const cell = y * columns + x;
      const top = y * 2 * columns + x;
      const bottom = top + columns;
      const topOpaque = isVisible(samples.alpha[top] ?? 0, threshold);
      const bottomOpaque = isVisible(samples.alpha[bottom] ?? 0, threshold);
      if (topOpaque) {
        cells.chars[cell] = UPPER_HALF;
        cells.fg[cell] = packColor(samples, top);
        if (bottomOpaque) cells.bg[cell] = packColor(samples, bottom);
      } else if (bottomOpaque) {
        cells.chars[cell] = LOWER_HALF;
        cells.fg[cell] = packColor(samples, bottom);
      }
    }
  }
  return cells;
}

function asciiCells(
  samples: Samples,
  count: number,
  threshold: number,
  rampPoints: number[],
): Cells {
  const cells = emptyCells(count);
  const last = rampPoints.length - 1;
  for (let cell = 0; cell < count; cell++) {
    if (!isVisible(samples.alpha[cell] ?? 0, threshold)) continue;
    const char = rampPoints[Math.round(luminance(samples, cell) * last)] ?? SPACE;
    if (char === SPACE) continue;
    cells.chars[cell] = char;
    cells.fg[cell] = packColor(samples, cell);
  }
  return cells;
}

export function imageToSprite(
  image: RgbaImage,
  options: ConvertOptions,
): Result<ConvertedSprite, ConvertError[]> {
  const rampPoints = [...(options.ramp ?? DEFAULT_RAMP)];
  const codePoints = rampPoints.map((char) => char.codePointAt(0) ?? SPACE);
  const errors = validate(image, options, codePoints);
  if (errors.length > 0) return err(errors);

  const cellAspect = options.cellAspect ?? DEFAULT_CELL_ASPECT;
  const threshold = options.alphaThreshold ?? DEFAULT_ALPHA_THRESHOLD;
  const { columns, rows } = fitSize(options.columns, image, cellAspect);
  const blocks = options.mode === "blocks";
  const samples = boxFilter(image, columns, blocks ? rows * 2 : rows);
  const cells = blocks
    ? blockCells(samples, columns, rows, threshold)
    : asciiCells(samples, columns * rows, threshold, codePoints);

  const sprite: Sprite = { name: "converted", width: columns, height: rows, ...cells };
  return ok({
    file: encodeSprite(sprite),
    columns,
    columnsReduced: columns !== options.columns,
  });
}
