import { describe, expect, test } from "vitest";
import { contrastRatio, REQUIRED_CONTRAST_PAIRS } from "./contrast";
import { themes } from "./registry";

describe("contrastRatio", () => {
  test("black on white is 21", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
  });

  test("is symmetric", () => {
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 5);
  });

  test("#777777 on white is about 4.48", () => {
    expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  });

  test("the same color is 1", () => {
    expect(contrastRatio("#ff5a36", "#ff5a36")).toBeCloseTo(1, 5);
  });
});

describe.each(themes.map((theme) => [theme.id, theme] as const))("theme %s", (_id, theme) => {
  test.each(REQUIRED_CONTRAST_PAIRS.map((pair) => [pair.name, pair] as const))(
    "%s meets its contrast",
    (_name, pair) => {
      const ratio = contrastRatio(pair.foreground(theme), pair.background(theme));
      expect(
        ratio,
        `theme "${theme.id}": ${pair.name} has contrast ${ratio.toFixed(2)}:1, needs ${pair.minimum}:1`,
      ).toBeGreaterThanOrEqual(pair.minimum);
    },
  );
});
