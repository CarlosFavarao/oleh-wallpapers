import { renderableChar } from "../renderer/renderable-char";
import { err, ok, type Result } from "../result";
import type { Sprite } from "../runtime/wallpaper-types";
import { z } from "../zod";

export type { Sprite };

export const SPRITE_NAME = /^[a-z0-9][a-z0-9-]{0,31}$/;
export const MAX_SPRITES = 32;
export const MAX_SPRITE_FILE_BYTES = 1.5 * 1024 * 1024;
export const MAX_SPRITE_WIDTH = 400;
export const MAX_SPRITE_HEIGHT = 200;
export const SPRITE_FILE_VERSION = 1;
export const TRANSPARENT = -1;

const MAX_ERRORS = 20;
const HEX_DIGITS = 6;
const NO_COLOR = "-".repeat(HEX_DIGITS);
const COLOR_GROUP = /^(?:[0-9a-fA-F]{6}|------)$/;

export type SpriteError = { file: string; path: string; message: string };

const spriteFileSchema = z.strictObject({
  spriteVersion: z.literal(SPRITE_FILE_VERSION, { error: "must be 1" }),
  width: z.number().int().min(1).max(MAX_SPRITE_WIDTH),
  height: z.number().int().min(1).max(MAX_SPRITE_HEIGHT),
  chars: z.array(z.string()),
  fg: z.array(z.string()),
  bg: z.array(z.string()).optional(),
});

export type SpriteFile = z.infer<typeof spriteFileSchema>;

export function spriteFileName(name: string): string {
  return `sprites/${name}.json`;
}

function describeIssue(file: string, issue: z.core.$ZodIssue): SpriteError {
  const path = issue.path.map(String).join(".");
  if (issue.code === "unrecognized_keys") {
    return { file, path, message: `has unknown keys: ${issue.keys.join(", ")}` };
  }
  return { file, path, message: issue.message };
}

function checkChars(file: string, spec: SpriteFile): SpriteError[] {
  if (spec.chars.length !== spec.height) {
    return [
      { file, path: "chars", message: `must have ${spec.height} rows, got ${spec.chars.length}` },
    ];
  }
  const errors: SpriteError[] = [];
  spec.chars.forEach((row, y) => {
    const points = [...row];
    if (points.length !== spec.width) {
      errors.push({
        file,
        path: `chars.${y}`,
        message: `must have ${spec.width} characters, got ${points.length}`,
      });
      return;
    }
    const x = points.findIndex((char) => {
      const codePoint = char.codePointAt(0) ?? 0;
      return renderableChar(codePoint) !== codePoint;
    });
    if (x >= 0) {
      errors.push({
        file,
        path: `chars.${y}.${x}`,
        message: "must be a printable character of the Basic Multilingual Plane, not a wide one",
      });
    }
  });
  return errors;
}

function checkColors(
  file: string,
  field: "fg" | "bg",
  rows: readonly string[],
  spec: SpriteFile,
): SpriteError[] {
  if (rows.length !== spec.height) {
    return [{ file, path: field, message: `must have ${spec.height} rows, got ${rows.length}` }];
  }
  const errors: SpriteError[] = [];
  rows.forEach((row, y) => {
    if (row.length !== spec.width * HEX_DIGITS) {
      errors.push({
        file,
        path: `${field}.${y}`,
        message: `must have ${spec.width} colors of ${HEX_DIGITS} characters, got ${row.length} characters`,
      });
      return;
    }
    for (let x = 0; x < spec.width; x++) {
      const group = row.slice(x * HEX_DIGITS, (x + 1) * HEX_DIGITS);
      if (COLOR_GROUP.test(group)) continue;
      errors.push({
        file,
        path: `${field}.${y}.${x}`,
        message: `"${group}" must be an RRGGBB color or ${NO_COLOR}`,
      });
      return;
    }
  });
  return errors;
}

function decodeColors(rows: readonly string[], width: number, height: number): Int32Array {
  const colors = new Int32Array(width * height);
  for (let y = 0; y < height; y++) {
    const row = rows[y] ?? "";
    for (let x = 0; x < width; x++) {
      const group = row.slice(x * HEX_DIGITS, (x + 1) * HEX_DIGITS);
      colors[y * width + x] = group === NO_COLOR ? TRANSPARENT : Number.parseInt(group, 16);
    }
  }
  return colors;
}

function decodeChars(rows: readonly string[], width: number, height: number): Uint32Array {
  const chars = new Uint32Array(width * height);
  for (let y = 0; y < height; y++) {
    [...(rows[y] ?? "")].forEach((char, x) => {
      chars[y * width + x] = char.codePointAt(0) ?? 0;
    });
  }
  return chars;
}

export function parseSprite(name: string, json: unknown): Result<Sprite, SpriteError[]> {
  const file = spriteFileName(name);
  if (!SPRITE_NAME.test(name)) {
    return err([{ file, path: "", message: `name must match ${SPRITE_NAME.source}` }]);
  }
  const parsed = spriteFileSchema.safeParse(json);
  if (!parsed.success) {
    return err(parsed.error.issues.slice(0, MAX_ERRORS).map((issue) => describeIssue(file, issue)));
  }
  const spec = parsed.data;
  const errors = [
    ...checkChars(file, spec),
    ...checkColors(file, "fg", spec.fg, spec),
    ...(spec.bg ? checkColors(file, "bg", spec.bg, spec) : []),
  ];
  if (errors.length > 0) return err(errors.slice(0, MAX_ERRORS));

  const { width, height } = spec;
  return ok({
    name,
    width,
    height,
    chars: decodeChars(spec.chars, width, height),
    fg: decodeColors(spec.fg, width, height),
    bg: spec.bg
      ? decodeColors(spec.bg, width, height)
      : new Int32Array(width * height).fill(TRANSPARENT),
  });
}

function encodeColor(color: number): string {
  return color === TRANSPARENT ? NO_COLOR : color.toString(16).padStart(HEX_DIGITS, "0");
}

function encodeRows(sprite: Sprite, cell: (index: number) => string): string[] {
  return Array.from({ length: sprite.height }, (_, y) =>
    Array.from({ length: sprite.width }, (_, x) => cell(y * sprite.width + x)).join(""),
  );
}

export function encodeSprite(sprite: Sprite): SpriteFile {
  const file: SpriteFile = {
    spriteVersion: SPRITE_FILE_VERSION,
    width: sprite.width,
    height: sprite.height,
    chars: encodeRows(sprite, (i) => String.fromCodePoint(sprite.chars[i] ?? 0x20)),
    fg: encodeRows(sprite, (i) => encodeColor(sprite.fg[i] ?? TRANSPARENT)),
  };
  if (sprite.bg.some((color) => color !== TRANSPARENT)) {
    file.bg = encodeRows(sprite, (i) => encodeColor(sprite.bg[i] ?? TRANSPARENT));
  }
  return file;
}
