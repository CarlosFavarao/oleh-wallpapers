import { CODE_TOKENS, type ColorToken, type Hex, type Theme } from "./theme";

function channel(hex: Hex, start: number): number {
  const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: Hex): number {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

export function contrastRatio(a: Hex, b: Hex): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

export type ContrastPair = {
  readonly name: string;
  readonly minimum: number;
  readonly foreground: (theme: Theme) => Hex;
  readonly background: (theme: Theme) => Hex;
};

function colorPair(foreground: ColorToken, background: ColorToken, minimum: number): ContrastPair {
  return {
    name: `${foreground} on ${background}`,
    minimum,
    foreground: (theme) => theme.colors[foreground],
    background: (theme) => theme.colors[background],
  };
}

export const REQUIRED_CONTRAST_PAIRS: readonly ContrastPair[] = [
  ...(["text", "text-muted"] as const).flatMap((foreground) =>
    (["bg", "surface", "raised"] as const).map((background) =>
      colorPair(foreground, background, 4.5),
    ),
  ),
  colorPair("on-accent", "accent", 4.5),
  colorPair("danger", "bg", 4.5),
  colorPair("danger", "surface", 4.5),
  ...CODE_TOKENS.map(
    (token): ContrastPair => ({
      name: `code ${token} on surface`,
      minimum: 4.5,
      foreground: (theme) => theme.code[token],
      background: (theme) => theme.colors.surface,
    }),
  ),
  colorPair("accent", "bg", 3),
  colorPair("line-strong", "raised", 3),
];
