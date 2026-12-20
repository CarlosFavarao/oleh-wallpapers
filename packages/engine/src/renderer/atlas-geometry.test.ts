import { describe, expect, it } from "vitest";
import {
  atlasCapacity,
  atlasTextureSize,
  createAtlasGeometry,
  grownAtlasRows,
  initialAtlasRows,
  MAX_ATLAS_SLOTS,
  slotOrigin,
} from "./atlas-geometry";

const box = { width: 10, height: 20 };

describe("atlas geometry", () => {
  it("places slots left to right, then top to bottom", () => {
    const geometry = createAtlasGeometry(box, 16384);
    expect(geometry.columns).toBe(64);
    expect(slotOrigin(geometry, 0)).toEqual({ x: 0, y: 0 });
    expect(slotOrigin(geometry, 1)).toEqual({ x: 10, y: 0 });
    expect(slotOrigin(geometry, 64)).toEqual({ x: 0, y: 20 });
    expect(slotOrigin(geometry, 130)).toEqual({ x: 20, y: 40 });
  });

  it("keeps old slots in place when the atlas grows", () => {
    const geometry = createAtlasGeometry(box, 16384);
    const before = slotOrigin(geometry, 200);
    const rows = grownAtlasRows(geometry, initialAtlasRows(geometry));
    expect(rows).toBe(8);
    expect(slotOrigin(geometry, 200)).toEqual(before);
  });

  it("doubles the height until the slot limit", () => {
    const geometry = createAtlasGeometry(box, 16384);
    const heights: number[] = [];
    for (let rows: number | null = initialAtlasRows(geometry); rows; ) {
      heights.push(atlasTextureSize(geometry, rows).height);
      rows = grownAtlasRows(geometry, rows);
    }
    expect(heights).toEqual([80, 160, 320, 640, 1280]);
    expect(geometry.maxSlots).toBe(MAX_ATLAS_SLOTS);
    expect(atlasCapacity(geometry, geometry.maxRows)).toBe(MAX_ATLAS_SLOTS);
  });

  it("stops at the texture size limit before the slot limit", () => {
    const geometry = createAtlasGeometry({ width: 100, height: 200 }, 2048);
    expect(geometry.columns).toBe(20);
    expect(geometry.maxRows).toBe(10);
    expect(geometry.maxSlots).toBe(200);
    const size = atlasTextureSize(geometry, geometry.maxRows);
    expect(size.width).toBeLessThanOrEqual(2048);
    expect(size.height).toBeLessThanOrEqual(2048);
    expect(grownAtlasRows(geometry, geometry.maxRows)).toBeNull();
  });

  it("clamps the last doubling to the maximum rows", () => {
    const geometry = createAtlasGeometry({ width: 100, height: 200 }, 2048);
    expect(grownAtlasRows(geometry, 8)).toBe(10);
  });

  it("caps capacity at the slot limit", () => {
    const geometry = createAtlasGeometry({ width: 8, height: 8 }, 65536);
    expect(atlasCapacity(geometry, geometry.maxRows)).toBe(MAX_ATLAS_SLOTS);
  });

  it("starts with a single row when glyphs are huge", () => {
    const geometry = createAtlasGeometry({ width: 384, height: 600 }, 16384);
    expect(initialAtlasRows(geometry)).toBe(1);
    const size = atlasTextureSize(geometry, 1);
    expect(size.width * size.height).toBeLessThan(16 * 1024 * 1024);
  });

  it("starts with four rows for ordinary glyphs", () => {
    expect(initialAtlasRows(createAtlasGeometry(box, 16384))).toBe(4);
  });

  it("survives a texture limit smaller than one glyph", () => {
    const geometry = createAtlasGeometry({ width: 100, height: 100 }, 50);
    expect(geometry.columns).toBe(1);
    expect(geometry.maxRows).toBe(1);
  });
});
