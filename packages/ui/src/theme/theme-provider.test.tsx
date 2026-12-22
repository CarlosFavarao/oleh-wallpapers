import { render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { Theme } from "./theme";
import { ThemeProvider, useTheme } from "./theme-provider";
import { galeria } from "./themes/galeria";

function ThemeName() {
  return <p>{useTheme().label}</p>;
}

afterEach(() => {
  document.documentElement.removeAttribute("style");
  document.documentElement.removeAttribute("data-theme");
});

test("applies the theme to the document root and exposes it to children", () => {
  render(
    <ThemeProvider theme={galeria}>
      <ThemeName />
    </ThemeProvider>,
  );
  expect(screen.getByText("Galeria")).toBeTruthy();
  expect(document.documentElement.dataset.theme).toBe("galeria");
  expect(document.documentElement.style.getPropertyValue("--color-accent")).toBe("#ff5a36");
});

test("loads the theme fonts", () => {
  const loadFonts = vi.fn(() => Promise.resolve());
  const theme: Theme = { ...galeria, loadFonts };
  render(<ThemeProvider theme={theme}>{null}</ThemeProvider>);
  expect(loadFonts).toHaveBeenCalledTimes(1);
});

test("useTheme outside a provider throws", () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  expect(() => render(<ThemeName />)).toThrow("ThemeProvider");
});
