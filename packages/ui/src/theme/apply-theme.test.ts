import { beforeEach, expect, test } from "vitest";
import { applyTheme } from "./apply-theme";
import type { Theme } from "./theme";
import { galeria } from "./themes/galeria";

const paper: Theme = {
  ...galeria,
  id: "paper",
  colorScheme: "light",
  colors: { ...galeria.colors, bg: "#f1ece1", accent: "#2a4dff" },
  shape: { ...galeria.shape, radiusControl: "0px", backdrop: "#f1ece1" },
};

let root: HTMLElement;

beforeEach(() => {
  root = document.createElement("div");
});

test("writes color, font and shape tokens as CSS variables", () => {
  applyTheme(root, galeria);
  expect(root.style.getPropertyValue("--color-bg")).toBe("#13100c");
  expect(root.style.getPropertyValue("--color-line-strong")).toBe("#7a6e5d");
  expect(root.style.getPropertyValue("--color-on-accent")).toBe("#1a0d08");
  expect(root.style.getPropertyValue("--font-display")).toBe(galeria.fonts.display);
  expect(root.style.getPropertyValue("--radius-control")).toBe("999px");
  expect(root.style.getPropertyValue("--shadow-stage")).toBe(galeria.shape.shadowStage);
  expect(root.style.getPropertyValue("--backdrop")).toBe(galeria.shape.backdrop);
});

test("sets data-theme and color-scheme", () => {
  applyTheme(root, galeria);
  expect(root.dataset.theme).toBe("galeria");
  expect(root.style.colorScheme).toBe("dark");
});

test("does not expose syntax colors as variables", () => {
  applyTheme(root, galeria);
  expect(root.style.cssText).not.toContain(galeria.code.keyword);
});

test("switching themes leaves no value from the previous theme", () => {
  applyTheme(root, galeria);
  applyTheme(root, paper);
  expect(root.dataset.theme).toBe("paper");
  expect(root.style.colorScheme).toBe("light");
  expect(root.style.getPropertyValue("--color-bg")).toBe("#f1ece1");
  expect(root.style.getPropertyValue("--color-accent")).toBe("#2a4dff");
  expect(root.style.getPropertyValue("--radius-control")).toBe("0px");
  expect(root.style.cssText).not.toContain("#13100c");
  expect(root.style.cssText).not.toContain("999px");
});
