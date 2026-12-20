const SPACE = 0x20;
const QUESTION_MARK = 0x3f;
const MAX_BMP = 0xffff;

const WIDE_RANGES: readonly (readonly [number, number])[] = [
  [0x1100, 0x11ff],
  [0x2e80, 0x2fff],
  [0x3000, 0x33ff],
  [0x3400, 0x4dbf],
  [0x4e00, 0x9fff],
  [0xa000, 0xa4cf],
  [0xa960, 0xa97f],
  [0xac00, 0xd7ff],
  [0xf900, 0xfaff],
  [0xfe10, 0xfe1f],
  [0xfe30, 0xfe6f],
  [0xff01, 0xff60],
  [0xffe0, 0xffe6],
];

const EMOJI_PRESENTATION = /\p{Emoji_Presentation}/u;

function isControl(codePoint: number): boolean {
  return codePoint < SPACE || (codePoint >= 0x7f && codePoint <= 0x9f);
}

function isSurrogate(codePoint: number): boolean {
  return codePoint >= 0xd800 && codePoint <= 0xdfff;
}

function isWide(codePoint: number): boolean {
  return WIDE_RANGES.some(([from, to]) => codePoint >= from && codePoint <= to);
}

export function renderableChar(codePoint: number): number {
  if (!Number.isInteger(codePoint) || codePoint < 0 || codePoint > MAX_BMP) return QUESTION_MARK;
  if (isControl(codePoint)) return SPACE;
  if (isSurrogate(codePoint) || isWide(codePoint)) return QUESTION_MARK;
  if (EMOJI_PRESENTATION.test(String.fromCodePoint(codePoint))) return QUESTION_MARK;
  return codePoint;
}
