import { describe, expect, it } from "vitest";
import { atlasCapacity, initialAtlasRows, slotOrigin } from "./atlas-geometry";
import { GlyphAtlas } from "./glyph-atlas";

function createAtlas(maxTextureSize = 4096) {
  return new GlyphAtlas({ box: { width: 9, height: 18 }, fontSize: 14, maxTextureSize });
}

function slotPixels(atlas: GlyphAtlas, slot: number) {
  const context = atlas.canvas.getContext("2d");
  if (!context) throw new Error("no 2d context");
  const { x, y } = slotOrigin(atlas.geometry, slot);
  return Array.from(context.getImageData(x, y, 9, 18).data);
}

describe("GlyphAtlas", () => {
  it("reserves slot 0 for space and slot 1 for the question mark", () => {
    const atlas = createAtlas();
    expect(atlas.slotFor(0x20)).toBe(0);
    expect(atlas.slotFor(0x3f)).toBe(1);
    expect(atlas.slotFor(0)).toBe(0);
  });

  it("gives each distinct character one slot", () => {
    const atlas = createAtlas();
    const a = atlas.slotFor(0x41);
    const b = atlas.slotFor(0x42);
    expect(a).not.toBe(b);
    expect(atlas.slotFor(0x41)).toBe(a);
  });

  it("maps unsupported characters to the question mark slot", () => {
    const atlas = createAtlas();
    expect(atlas.slotFor(0x6f22)).toBe(1);
    expect(atlas.slotFor(0x1f600)).toBe(1);
  });

  it("draws the full block over the whole box", () => {
    const atlas = createAtlas();
    const pixels = slotPixels(atlas, atlas.slotFor(0x2588));
    for (let index = 0; index < pixels.length; index += 4) {
      expect(pixels[index]).toBe(255);
    }
  });

  it("leaves a space black", () => {
    const atlas = createAtlas();
    expect(slotPixels(atlas, 0).every((value, index) => index % 4 === 3 || value === 0)).toBe(true);
  });

  it("keeps old glyphs intact after growing", () => {
    const atlas = createAtlas();
    const slot = atlas.slotFor(0x41);
    const before = slotPixels(atlas, slot);
    const firstCapacity = atlasCapacity(atlas.geometry, initialAtlasRows(atlas.geometry));
    for (let char = 0x100; char < 0x100 + firstCapacity + 10; char++) atlas.slotFor(char);
    expect(atlas.slotFor(0x41)).toBe(slot);
    expect(slotPixels(atlas, slot)).toEqual(before);
    expect(atlas.canvas.height).toBeGreaterThan(initialAtlasRows(atlas.geometry) * 18);
  });

  it("falls back to the question mark once full", () => {
    const atlas = createAtlas(64);
    const capacity = atlas.geometry.maxSlots;
    const slots = new Set<number>();
    for (let char = 0x100; char < 0x100 + capacity + 20; char++) slots.add(atlas.slotFor(char));
    expect(Math.max(...slots)).toBeLessThan(capacity);
    expect(atlas.slotFor(0x100 + capacity + 19)).toBe(1);
  });

  it("reports changes once", () => {
    const atlas = createAtlas();
    expect(atlas.takeChanges()).toBe(true);
    expect(atlas.takeChanges()).toBe(false);
    atlas.slotFor(0x41);
    expect(atlas.takeChanges()).toBe(true);
  });
});
