import { describe, expect, it } from "vitest";
import type { Manifest } from "../manifest/manifest";
import { computeGridLayout, type FontMetrics } from "./grid-layout";

const metrics: FontMetrics = { advance: 0.5, lineHeight: 1.25 };
const defaults: Manifest["render"] = {
  fps: 30,
  fontSize: 16,
  background: "#000000",
  foreground: "#ffffff",
};

function layout(size: Partial<Parameters<typeof computeGridLayout>[0]>) {
  return computeGridLayout({
    width: 1920,
    height: 1080,
    devicePixelRatio: 1,
    render: defaults,
    metrics,
    ...size,
  });
}

describe("computeGridLayout", () => {
  it("fits as many cells as the font size allows at 1080p", () => {
    const result = layout({});
    expect(result.cols).toBe(240);
    expect(result.rows).toBe(54);
    expect(result.cellWidth).toBe(8);
    expect(result.cellHeight).toBe(20);
    expect(result.fontSize).toBe(16);
    expect(result.aspect).toBeCloseTo(0.4);
  });

  it("covers the whole canvas with fractional cells", () => {
    const result = layout({ width: 1003, height: 707 });
    expect(result.cols * result.cellWidth).toBeCloseTo(1003);
    expect(result.rows * result.cellHeight).toBeCloseTo(707);
    expect(result.cellWidth).not.toBe(Math.floor(result.cellWidth));
  });

  it("scales the font and grid for 4K", () => {
    const result = layout({ width: 3840, height: 2160 });
    expect(result.cols).toBe(480);
    expect(result.rows).toBe(108);
  });

  it("scales only the font size by the device pixel ratio", () => {
    const result = layout({ width: 1920, height: 1080, devicePixelRatio: 1.5 });
    expect(result.fontSize).toBe(24);
    expect(result.cols).toBe(160);
    expect(result.rows).toBe(36);
  });

  it("keeps cols fixed and fits the font to them", () => {
    const result = layout({ render: { ...defaults, cols: 100 } });
    expect(result.cols).toBe(100);
    expect(result.cellWidth).toBe(19.2);
    expect(result.fontSize).toBeCloseTo(38.4);
    expect(result.rows).toBe(Math.floor(1080 / (38.4 * 1.25)));
  });

  it("never returns less than one cell", () => {
    const result = layout({ width: 3, height: 2 });
    expect(result.cols).toBe(1);
    expect(result.rows).toBe(1);
    expect(result.cellWidth).toBe(3);
    expect(result.cellHeight).toBe(2);
  });

  it("survives a zero-sized canvas", () => {
    const result = layout({ width: 0, height: 0 });
    expect(result.cols).toBe(1);
    expect(result.rows).toBe(1);
    expect(Number.isFinite(result.aspect)).toBe(true);
  });
});
