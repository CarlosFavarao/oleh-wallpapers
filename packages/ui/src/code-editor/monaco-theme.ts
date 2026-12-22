import type { Hex, Theme } from "../theme";

export type MonacoThemeData = {
  base: "vs" | "vs-dark";
  inherit: false;
  rules: { token: string; foreground: string; fontStyle?: string }[];
  colors: Record<string, string>;
};

const SELECTION_ALPHA = "40";
const SOFT_ALPHA = "26";
const TRANSPARENT_ALPHA = "00";
const SCROLLBAR_ALPHA = "55";
const SCROLLBAR_HOVER_ALPHA = "88";
const SCROLLBAR_ACTIVE_ALPHA = "aa";

function bare(hex: Hex): string {
  return hex.slice(1);
}

function withAlpha(hex: Hex, alpha: string): string {
  return `${hex}${alpha}`;
}

export function monacoThemeId(theme: Theme): string {
  return `oleh-${theme.id}`;
}

export function monacoTheme(theme: Theme): MonacoThemeData {
  const { colors, code } = theme;
  const rule = (token: string, hex: Hex, fontStyle?: string) => ({
    token,
    foreground: bare(hex),
    ...(fontStyle ? { fontStyle } : {}),
  });
  return {
    base: theme.colorScheme === "dark" ? "vs-dark" : "vs",
    inherit: false,
    rules: [
      rule("", code.plain),
      rule("identifier", code.plain),
      rule("delimiter", code.plain),
      rule("keyword", code.keyword),
      rule("string", code.string),
      rule("string.key.json", code.type),
      rule("string.value.json", code.string),
      rule("number", code.number),
      rule("type", code.type),
      rule("type.identifier", code.type),
      rule("function", code.function),
      rule("comment", code.comment, "italic"),
    ],
    colors: {
      "editor.background": colors.surface,
      "editor.foreground": colors.text,
      "editorLineNumber.foreground": colors["text-muted"],
      "editorLineNumber.activeForeground": colors.text,
      "editor.selectionBackground": withAlpha(colors.accent, SELECTION_ALPHA),
      "editor.inactiveSelectionBackground": withAlpha(colors.accent, SOFT_ALPHA),
      "editor.lineHighlightBackground": withAlpha(colors.raised, TRANSPARENT_ALPHA),
      "editor.lineHighlightBorder": withAlpha(colors.raised, TRANSPARENT_ALPHA),
      "editorCursor.foreground": colors.accent,
      "editorError.foreground": colors.danger,
      "editorWarning.foreground": code.number,
      "editorIndentGuide.background1": colors.line,
      "editorIndentGuide.activeBackground1": colors["line-strong"],
      "editorWhitespace.foreground": colors.line,
      ...Object.fromEntries(
        [1, 2, 3, 4, 5, 6].map((level) => [
          `editorBracketHighlight.foreground${level}`,
          code.plain,
        ]),
      ),
      "editorBracketHighlight.unexpectedBracket.foreground": colors.danger,
      "editorBracketMatch.background": withAlpha(colors.accent, SOFT_ALPHA),
      "editorBracketMatch.border": colors["line-strong"],
      "editorWidget.background": colors.raised,
      "editorWidget.foreground": colors.text,
      "editorWidget.border": colors["line-strong"],
      "editorHoverWidget.background": colors.raised,
      "editorHoverWidget.foreground": colors.text,
      "editorHoverWidget.border": colors["line-strong"],
      "editorSuggestWidget.background": colors.raised,
      "editorSuggestWidget.foreground": colors.text,
      "editorSuggestWidget.border": colors["line-strong"],
      "editorSuggestWidget.selectedBackground": withAlpha(colors.accent, SELECTION_ALPHA),
      "editorSuggestWidget.highlightForeground": colors.accent,
      "scrollbarSlider.background": withAlpha(colors["line-strong"], SCROLLBAR_ALPHA),
      "scrollbarSlider.hoverBackground": withAlpha(colors["line-strong"], SCROLLBAR_HOVER_ALPHA),
      "scrollbarSlider.activeBackground": withAlpha(colors["line-strong"], SCROLLBAR_ACTIVE_ALPHA),
      focusBorder: colors.accent,
    },
  };
}
