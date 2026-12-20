export const MAX_ATLAS_SLOTS = 4096;
const MAX_ATLAS_COLUMNS = 64;
const INITIAL_ATLAS_ROWS = 4;
const INITIAL_ATLAS_PIXEL_BUDGET = 4 * 1024 * 1024;

export type GlyphBox = { width: number; height: number };

export type AtlasGeometry = {
  box: GlyphBox;
  columns: number;
  maxRows: number;
  maxSlots: number;
};

export function createAtlasGeometry(box: GlyphBox, maxTextureSize: number): AtlasGeometry {
  const columns = Math.max(1, Math.min(MAX_ATLAS_COLUMNS, Math.floor(maxTextureSize / box.width)));
  const maxRows = Math.max(
    1,
    Math.min(Math.floor(maxTextureSize / box.height), Math.ceil(MAX_ATLAS_SLOTS / columns)),
  );
  return { box, columns, maxRows, maxSlots: Math.min(MAX_ATLAS_SLOTS, columns * maxRows) };
}

export function initialAtlasRows(geometry: AtlasGeometry): number {
  const rowPixels = geometry.columns * geometry.box.width * geometry.box.height;
  const affordableRows = Math.floor(INITIAL_ATLAS_PIXEL_BUDGET / rowPixels);
  return Math.max(1, Math.min(geometry.maxRows, INITIAL_ATLAS_ROWS, affordableRows));
}

export function grownAtlasRows(geometry: AtlasGeometry, rows: number): number | null {
  return rows >= geometry.maxRows ? null : Math.min(geometry.maxRows, rows * 2);
}

export function atlasCapacity(geometry: AtlasGeometry, rows: number): number {
  return Math.min(geometry.maxSlots, rows * geometry.columns);
}

export function atlasTextureSize(geometry: AtlasGeometry, rows: number) {
  return { width: geometry.columns * geometry.box.width, height: rows * geometry.box.height };
}

export function slotOrigin(geometry: AtlasGeometry, slot: number) {
  return {
    x: (slot % geometry.columns) * geometry.box.width,
    y: Math.floor(slot / geometry.columns) * geometry.box.height,
  };
}
