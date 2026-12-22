export type Hex = `#${string}`;

export const COLOR_TOKENS = [
  "bg",
  "surface",
  "raised",
  "line",
  "line-strong",
  "text",
  "text-muted",
  "accent",
  "on-accent",
  "danger",
  "success",
  "stage",
] as const;

export const CODE_TOKENS = [
  "keyword",
  "string",
  "number",
  "type",
  "function",
  "comment",
  "plain",
] as const;

export type ColorToken = (typeof COLOR_TOKENS)[number];
export type CodeToken = (typeof CODE_TOKENS)[number];

export type Theme = {
  readonly id: string;
  readonly label: string;
  readonly colorScheme: "dark" | "light";
  readonly colors: Readonly<Record<ColorToken, Hex>>;
  readonly fonts: Readonly<{ display: string; body: string; mono: string }>;
  readonly shape: Readonly<{
    radiusControl: string;
    radiusPanel: string;
    radiusStage: string;
    shadowStage: string;
    backdrop: string;
  }>;
  readonly code: Readonly<Record<CodeToken, Hex>>;
  readonly loadFonts: () => Promise<unknown>;
};
