import { expect, test } from "vitest";
import { defaultTheme, findTheme, themes } from "./registry";

test("the default theme is the galeria and is registered", () => {
  expect(defaultTheme.id).toBe("galeria");
  expect(themes).toContain(defaultTheme);
});

test("findTheme returns the theme for a known id", () => {
  expect(findTheme("galeria")).toBe(defaultTheme);
});

test("findTheme returns undefined for an unknown id", () => {
  expect(findTheme("nope")).toBeUndefined();
});

test("theme ids are unique", () => {
  expect(new Set(themes.map((theme) => theme.id)).size).toBe(themes.length);
});

test.each(themes.map((theme) => [theme.id, theme] as const))(
  "theme %s has every color as #rrggbb",
  (_id, theme) => {
    const all = [...Object.entries(theme.colors), ...Object.entries(theme.code)];
    for (const [token, value] of all) {
      expect(value, `theme "${theme.id}": ${token}`).toMatch(/^#[0-9a-f]{6}$/i);
    }
  },
);
