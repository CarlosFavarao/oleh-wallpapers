import type { GridBuffers } from "../grid-buffers";
import type { Manifest } from "../manifest/manifest";
import { measureFontMetrics } from "./font-metrics";
import { GlyphAtlas } from "./glyph-atlas";
import { computeGridLayout, type FontMetrics, type GridLayout } from "./grid-layout";
import { GridPipeline } from "./grid-pipeline";

export type ResizeInput = {
  width: number;
  height: number;
  devicePixelRatio: number;
  render: Manifest["render"];
};

export class GlyphRenderer {
  private gl: WebGL2RenderingContext;
  private pipeline: GridPipeline;
  private metrics: FontMetrics = measureFontMetrics();
  private layout: GridLayout | null = null;
  private atlas: GlyphAtlas | null = null;
  private lastBuffers: GridBuffers | null = null;
  private slots = new Uint16Array(0);

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false });
    if (!gl) throw new Error("WebGL2 is not available in this browser");
    this.gl = gl;
    this.pipeline = new GridPipeline(gl);
    canvas.addEventListener("webglcontextlost", this.handleContextLost);
    canvas.addEventListener("webglcontextrestored", this.handleContextRestored);
  }

  resize(size: ResizeInput): GridLayout {
    const width = Math.max(1, Math.round(size.width));
    const height = Math.max(1, Math.round(size.height));
    const layout = computeGridLayout({ ...size, width, height, metrics: this.metrics });
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    this.layout = layout;
    this.atlas = this.atlasFor(layout);
    if (this.lastBuffers) this.draw(this.lastBuffers);
    return layout;
  }

  draw(buffers: GridBuffers) {
    const { layout, atlas } = this;
    this.lastBuffers = buffers;
    if (!layout || !atlas || this.gl.isContextLost()) return;

    const length = buffers.cols * buffers.rows;
    if (this.slots.length !== length) this.slots = new Uint16Array(length);
    for (let index = 0; index < length; index++) {
      this.slots[index] = atlas.slotFor(buffers.chars[index] ?? 0);
    }
    if (atlas.takeChanges()) this.pipeline.uploadAtlas(atlas.canvas);

    this.pipeline.draw(
      {
        cols: buffers.cols,
        rows: buffers.rows,
        slots: this.slots,
        fg: new Uint8Array(buffers.fg.buffer, buffers.fg.byteOffset, buffers.fg.byteLength),
        bg: new Uint8Array(buffers.bg.buffer, buffers.bg.byteOffset, buffers.bg.byteLength),
      },
      {
        canvasSize: { width: this.canvas.width, height: this.canvas.height },
        box: atlas.geometry.box,
        atlasColumns: atlas.geometry.columns,
      },
    );
  }

  dispose() {
    this.canvas.removeEventListener("webglcontextlost", this.handleContextLost);
    this.canvas.removeEventListener("webglcontextrestored", this.handleContextRestored);
    this.pipeline.dispose();
    this.atlas = null;
    this.lastBuffers = null;
  }

  private handleContextLost = (event: Event) => {
    event.preventDefault();
  };

  private handleContextRestored = () => {
    this.pipeline = new GridPipeline(this.gl);
    if (this.layout) this.atlas = this.createAtlas(this.layout);
    if (this.lastBuffers) this.draw(this.lastBuffers);
  };

  private atlasFor(layout: GridLayout): GlyphAtlas {
    const box = { width: Math.ceil(layout.cellWidth), height: Math.ceil(layout.cellHeight) };
    const current = this.atlas;
    if (
      current &&
      current.geometry.box.width === box.width &&
      current.geometry.box.height === box.height &&
      current.fontSize === layout.fontSize
    ) {
      return current;
    }
    return this.createAtlas(layout);
  }

  private createAtlas(layout: GridLayout): GlyphAtlas {
    return new GlyphAtlas({
      box: { width: Math.ceil(layout.cellWidth), height: Math.ceil(layout.cellHeight) },
      fontSize: layout.fontSize,
      maxTextureSize: this.pipeline.maxTextureSize,
    });
  }
}
