import {
  type AtlasGeometry,
  atlasCapacity,
  atlasTextureSize,
  createAtlasGeometry,
  type GlyphBox,
  grownAtlasRows,
  initialAtlasRows,
  slotOrigin,
} from "./atlas-geometry";
import { renderableChar } from "./renderable-char";

export const FONT_FAMILY = '"Cascadia Mono", monospace';

const SPACE_SLOT = 0;
const QUESTION_MARK_SLOT = 1;
const FIRST_FREE_SLOT = 2;
const SPACE = 0x20;
const QUESTION_MARK = 0x3f;
const FULL_BLOCK = 0x2588;
const MAX_BMP_CHAR = 0xffff;

export type GlyphAtlasConfig = {
  box: GlyphBox;
  fontSize: number;
  maxTextureSize: number;
};

function createAtlasCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("2D canvas is not available");
  context.fillStyle = "#000";
  context.fillRect(0, 0, width, height);
  return { canvas, context };
}

export class GlyphAtlas {
  readonly geometry: AtlasGeometry;
  readonly fontSize: number;
  private slotByChar = new Uint16Array(MAX_BMP_CHAR + 1);
  private rows: number;
  private nextSlot = FIRST_FREE_SLOT;
  private surface: ReturnType<typeof createAtlasCanvas>;
  private changed = true;

  constructor({ box, fontSize, maxTextureSize }: GlyphAtlasConfig) {
    this.geometry = createAtlasGeometry(box, maxTextureSize);
    this.fontSize = fontSize;
    this.rows = initialAtlasRows(this.geometry);
    const size = atlasTextureSize(this.geometry, this.rows);
    this.surface = createAtlasCanvas(size.width, size.height);
    this.reserve(SPACE_SLOT, SPACE);
    this.reserve(QUESTION_MARK_SLOT, QUESTION_MARK);
  }

  get canvas(): HTMLCanvasElement {
    return this.surface.canvas;
  }

  slotFor(char: number): number {
    const known = char <= MAX_BMP_CHAR ? (this.slotByChar[char] ?? 0) : 0;
    if (known > 0) return known - 1;

    const glyph = renderableChar(char);
    const slot = glyph === char ? this.allocate(glyph) : this.slotFor(glyph);
    if (char <= MAX_BMP_CHAR) this.slotByChar[char] = slot + 1;
    return slot;
  }

  takeChanges(): boolean {
    const changed = this.changed;
    this.changed = false;
    return changed;
  }

  private reserve(slot: number, glyph: number) {
    this.rasterize(slot, glyph);
    this.slotByChar[glyph] = slot + 1;
  }

  private allocate(glyph: number): number {
    if (this.nextSlot >= atlasCapacity(this.geometry, this.rows) && !this.grow()) {
      return QUESTION_MARK_SLOT;
    }
    const slot = this.nextSlot++;
    this.rasterize(slot, glyph);
    this.changed = true;
    return slot;
  }

  private grow(): boolean {
    const rows = grownAtlasRows(this.geometry, this.rows);
    if (rows === null) return false;
    const size = atlasTextureSize(this.geometry, rows);
    const next = createAtlasCanvas(size.width, size.height);
    next.context.drawImage(this.surface.canvas, 0, 0);
    this.surface = next;
    this.rows = rows;
    return true;
  }

  private rasterize(slot: number, glyph: number) {
    const { context } = this.surface;
    const { width, height } = this.geometry.box;
    const origin = slotOrigin(this.geometry, slot);
    context.save();
    context.beginPath();
    context.rect(origin.x, origin.y, width, height);
    context.clip();
    context.fillStyle = "#fff";
    if (glyph === FULL_BLOCK) {
      context.fillRect(origin.x, origin.y, width, height);
    } else if (glyph !== SPACE) {
      this.drawText(origin, String.fromCodePoint(glyph));
    }
    context.restore();
  }

  private drawText(origin: { x: number; y: number }, text: string) {
    const { context } = this.surface;
    context.font = `${this.fontSize}px ${FONT_FAMILY}`;
    context.textBaseline = "alphabetic";
    const metrics = context.measureText("M");
    const lineHeight = metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent;
    context.setTransform(
      this.geometry.box.width / metrics.width,
      0,
      0,
      this.geometry.box.height / lineHeight,
      origin.x,
      origin.y,
    );
    context.fillText(text, 0, metrics.fontBoundingBoxAscent, metrics.width);
  }
}
