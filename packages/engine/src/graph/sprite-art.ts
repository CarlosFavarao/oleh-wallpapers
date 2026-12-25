const MIRRORED_GLYPH: Readonly<Record<string, string>> = {
  "(": ")",
  ")": "(",
  "[": "]",
  "]": "[",
  "{": "}",
  "}": "{",
  "<": ">",
  ">": "<",
  "/": "\\",
  "\\": "/",
};

export type SpriteTables = {
  readonly rows: readonly (readonly string[])[];
  readonly mirrored: readonly (readonly string[])[];
};

function mirrorGlyph(glyph: string): string {
  return Object.hasOwn(MIRRORED_GLYPH, glyph) ? (MIRRORED_GLYPH[glyph] ?? glyph) : glyph;
}

export function spriteTables(art: string): SpriteTables {
  const lines = art.split("\n").map((line) => [...line]);
  const width = Math.max(...lines.map((line) => line.length));
  const rows = lines.map((line) => [...line, ...Array<string>(width - line.length).fill(" ")]);
  const mirrored = rows.map((row) => row.map(mirrorGlyph).reverse());
  return { rows, mirrored };
}
