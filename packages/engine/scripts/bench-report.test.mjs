import { describe, expect, test } from "vitest";
import { budgetVerdict, combineRounds, formatTable, summarize } from "./bench-report.mjs";
import { discoverWallpapers } from "./bench-wallpapers.mjs";

describe("summarize", () => {
  test("reports nearest-rank percentiles of unsorted samples", () => {
    const samples = Array.from({ length: 100 }, (_, index) => 100 - index);
    expect(summarize(samples)).toEqual({ count: 100, p50: 50, p95: 95, mean: 50.5, max: 100 });
  });

  test("has nothing to say without samples", () => {
    expect(summarize(null)).toBeNull();
    expect(summarize([])).toBeNull();
  });
});

describe("combineRounds", () => {
  test("takes the median round and the p95 range between rounds", () => {
    const rounds = [
      { p50: 1, p95: 4 },
      { p50: 3, p95: 5 },
      { p50: 2, p95: 6 },
    ];
    expect(combineRounds(rounds)).toMatchObject({
      p50: 2,
      p95: 5,
      p95Min: 4,
      p95Max: 6,
      p95Spread: 0.4,
    });
  });

  test("is missing when any round could not measure", () => {
    expect(combineRounds([{ p50: 1, p95: 2 }, null])).toBeNull();
  });
});

describe("budgetVerdict", () => {
  test("judges only the 1080p p95 against 8 ms", () => {
    expect(budgetVerdict("1080p", { p95: 7.99 })).toBe("pass");
    expect(budgetVerdict("1080p", { p95: 8 })).toBe("over");
    expect(budgetVerdict("4K", { p95: 30 })).toBe("-");
  });
});

describe("formatTable", () => {
  const frame = { p50: 9.5, p95: 11.25, p95Min: 10, p95Max: 12.5, p95Spread: 0.22 };
  const row = {
    wallpaper: "aquarium",
    source: "graph",
    mode: "grid",
    screen: "1080p",
    grid: { cols: 409, rows: 116 },
    fontSize: 8,
    glow: 0.3,
    frame,
    draw: { p95: 0.7 },
    gpu: null,
    gpuGlow: { p95: 1.3 },
  };

  test("prints one aligned line per row under the header", () => {
    const lines = formatTable([row, { ...row, wallpaper: "rain", glow: 0 }]).split("\n");
    expect(lines).toHaveLength(4);
    expect(lines[0]).toMatch(/^wallpaper\s+kind\s+screen\s+grid\s+font\s+frame p50\s+frame p95/);
    expect(lines[2].split(/\s{2,}/)).toEqual([
      "aquarium",
      "graph grid",
      "1080p",
      "409x116",
      "8",
      "9.50",
      "11.25",
      "10.00-12.50",
      "22%",
      "over",
      "0.70",
      "n/a",
      "1.30",
    ]);
    expect(lines[3].endsWith(" -")).toBe(true);
  });
});

describe("discoverWallpapers", () => {
  test("finds every bundled wallpaper with its source and sprites, and skips templates", async () => {
    const wallpapers = await discoverWallpapers();
    const byName = Object.fromEntries(wallpapers.map((wallpaper) => [wallpaper.name, wallpaper]));
    expect(Object.keys(byName)).toEqual(expect.arrayContaining(["aquarium", "plasma", "rain"]));
    expect(byName.templates).toBeUndefined();
    expect(byName.aquarium.source).toBe("graph");
    expect(byName.plasma.source).toBe("code");
    expect(Object.keys(byName.aquarium.sprites).length).toBeGreaterThan(0);
    expect(byName.plasma.manifest.id).toBe("plasma");
  });
});
