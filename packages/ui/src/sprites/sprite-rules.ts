import { encodeSprite, parseSprite, type Sprite, type SpriteFile } from "@oleh-wallpapers/engine";

export const SPRITE_LIMIT = 32;
export const SPRITE_FILE_LIMIT_BYTES = 1.5 * 1024 * 1024;
export const PACKAGE_LIMIT_BYTES = 5 * 1024 * 1024;

const NAME_MAX_LENGTH = 32;
const FALLBACK_NAME = "sprite";
const PLAIN_PROPERTY = /^[a-z][a-z0-9]*$/;
const PROBE_FILE: SpriteFile = {
  spriteVersion: 1,
  width: 1,
  height: 1,
  chars: [" "],
  fg: ["------"],
};
const encoder = new TextEncoder();

export function spriteFileBytes(file: SpriteFile): number {
  return encoder.encode(JSON.stringify(file, null, 2)).byteLength;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function nameProblem(name: string, others: ReadonlySet<string>): string | null {
  if (name === "") return "Enter a name.";
  if (!parseSprite(name, PROBE_FILE).ok) {
    return "Use 1 to 32 characters: lowercase letters, digits and hyphens, starting with a letter or digit.";
  }
  if (others.has(name)) return `A sprite named ${name} already exists. Pick another name.`;
  return null;
}

export function suggestSpriteName(fileName: string, taken: ReadonlySet<string>): string {
  const stem = fileName.replace(/\.[^.]*$/, "");
  const slug = stem
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, NAME_MAX_LENGTH)
    .replace(/-+$/, "");
  const base = slug === "" ? FALLBACK_NAME : slug;
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const suffix = `-${n}`;
    const candidate = `${base.slice(0, NAME_MAX_LENGTH - suffix.length).replace(/-+$/, "")}${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
}

export function spriteReference(name: string): string {
  return PLAIN_PROPERTY.test(name) ? `ctx.sprites.${name}` : `ctx.sprites["${name}"]`;
}

export function spritesBytes(sprites: readonly Sprite[]): number {
  return sprites.reduce((sum, sprite) => sum + spriteFileBytes(encodeSprite(sprite)), 0);
}

export type SpriteWeights = {
  count: number;
  existingBytes: number;
  candidateBytes: number;
  otherBytes: number;
};

export function limitProblem({
  count,
  existingBytes,
  candidateBytes,
  otherBytes,
}: SpriteWeights): string | null {
  if (count >= SPRITE_LIMIT) {
    return `A wallpaper holds at most ${SPRITE_LIMIT} sprites. Delete one to add another.`;
  }
  if (candidateBytes > SPRITE_FILE_LIMIT_BYTES) {
    return `This sprite is ${formatBytes(candidateBytes)}, over the ${formatBytes(SPRITE_FILE_LIMIT_BYTES)} limit for one sprite. Use fewer columns.`;
  }
  const total = otherBytes + existingBytes + candidateBytes;
  if (total > PACKAGE_LIMIT_BYTES) {
    return `The package would be ${formatBytes(total)} unpacked, over the ${formatBytes(PACKAGE_LIMIT_BYTES)} package limit. Delete a sprite or use fewer columns.`;
  }
  return null;
}
