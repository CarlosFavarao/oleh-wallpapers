import { describe, expect, it } from "vitest";
import type { Theme } from "../theme";
import { defaultTheme } from "../theme";
import { monacoTheme, monacoThemeId } from "./monaco-theme";

const dawn: Theme = {
  ...defaultTheme,
  id: "dawn",
  colorScheme: "light",
  colors: { ...defaultTheme.colors, surface: "#f4efe6", accent: "#0044cc", text: "#1a1a1a" },
  code: { ...defaultTheme.code, keyword: "#aa2200" },
};

function foreground(data: ReturnType<typeof monacoTheme>, token: string) {
  return data.rules.find((rule) => rule.token === token)?.foreground;
}

describe("monacoTheme", () => {
  it("paints the editor with the surface and text colors", () => {
    const { colors } = monacoTheme(defaultTheme);
    expect(colors["editor.background"]).toBe(defaultTheme.colors.surface);
    expect(colors["editor.foreground"]).toBe(defaultTheme.colors.text);
    expect(colors["editorLineNumber.foreground"]).toBe(defaultTheme.colors["text-muted"]);
    expect(colors["editorLineNumber.activeForeground"]).toBe(defaultTheme.colors.text);
  });

  it("selects with the accent at 25%", () => {
    const { colors } = monacoTheme(defaultTheme);
    expect(colors["editor.selectionBackground"]).toBe(`${defaultTheme.colors.accent}40`);
  });

  it("takes the syntax colors from the code tokens", () => {
    const data = monacoTheme(defaultTheme);
    expect(foreground(data, "keyword")).toBe(defaultTheme.code.keyword.slice(1));
    expect(foreground(data, "string")).toBe(defaultTheme.code.string.slice(1));
    expect(foreground(data, "number")).toBe(defaultTheme.code.number.slice(1));
    expect(foreground(data, "type.identifier")).toBe(defaultTheme.code.type.slice(1));
    expect(foreground(data, "comment")).toBe(defaultTheme.code.comment.slice(1));
    expect(data.rules.find((rule) => rule.token === "comment")?.fontStyle).toBe("italic");
  });

  it("changes every color when the theme changes", () => {
    const data = monacoTheme(dawn);
    expect(data.base).toBe("vs");
    expect(data.colors["editor.background"]).toBe("#f4efe6");
    expect(data.colors["editor.selectionBackground"]).toBe("#0044cc40");
    expect(foreground(data, "keyword")).toBe("aa2200");
    expect(data.colors["editor.background"]).not.toBe(
      monacoTheme(defaultTheme).colors["editor.background"],
    );
  });

  it("names the theme after its id", () => {
    expect(monacoThemeId(dawn)).toBe("oleh-dawn");
  });
});
