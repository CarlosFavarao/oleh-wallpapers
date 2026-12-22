export const TEXT_THUMBNAIL_SIZE = 8;

const RAMP = [" ", ".", ":", "-", "=", "+", "*", "#"] as const;

function hashSeed(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
  }
  return hash >>> 0;
}

export type TextThumbnailCell = { key: string; char: string };

export function textThumbnailCells(id: string): TextThumbnailCell[] {
  let state = hashSeed(id) || 1;
  const cells: TextThumbnailCell[] = [];
  for (let index = 0; index < TEXT_THUMBNAIL_SIZE ** 2; index += 1) {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    cells.push({
      key: `${Math.floor(index / TEXT_THUMBNAIL_SIZE)}-${index % TEXT_THUMBNAIL_SIZE}`,
      char: RAMP[state % RAMP.length] ?? " ",
    });
  }
  return cells;
}
