import type { GridBuffers } from "../grid-buffers";
import type { Manifest } from "../manifest/manifest";
import { measureFontMetrics } from "./font-metrics";
import { GlowPass } from "./glow-pass";
import { GlyphAtlas } from "./glyph-atlas";
import { computeGridLayout, type FontMetrics, type GridLayout } from "./grid-layout";
import { GridPipeline } from "./grid-pipeline";

export type ResizeInput = {
  width: number;
  height: number;
  devicePixelRatio: number;
  render: Manifest["render"];
};

export type GlyphRendererOptions = {
  disableGlow?: boolean;
};

type ContextRecord = {
  loseContext: WEBGL_lose_context | null;
  owner: GlyphRenderer | null;
};

const contexts = new WeakMap<WebGL2RenderingContext, ContextRecord>();

function preventDefault(event: Event) {
  event.preventDefault();
}

function release(canvas: HTMLCanvasElement, extension: WEBGL_lose_context | null) {
  canvas.addEventListener("webglcontextlost", preventDefault, { once: true });
  extension?.loseContext();
}

function releaseIfUnclaimed(event: Event) {
  const canvas = event.currentTarget;
  if (!(canvas instanceof HTMLCanvasElement)) return;
  const gl = canvas.getContext("webgl2");
  const record = gl && contexts.get(gl);
  if (!gl || !record || record.owner) return;
  record.loseContext ??= gl.getExtension("WEBGL_lose_context");
  release(canvas, record.loseContext);
}

export class GlyphRenderer {
  private gl: WebGL2RenderingContext;
  private pipeline: GridPipeline | null = null;
  private glowPass: GlowPass | null = null;
  private glow = 0;
  private record: ContextRecord;
  private metrics: FontMetrics = measureFontMetrics();
  private layout: GridLayout | null = null;
  private atlas: GlyphAtlas | null = null;
  private lastBuffers: GridBuffers | null = null;
  private slots = new Uint16Array(0);

  constructor(
    private canvas: HTMLCanvasElement,
    private options: GlyphRendererOptions = {},
  ) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false });
    if (!gl) throw new Error("WebGL2 is not available in this browser");
    this.gl = gl;
    this.record = contexts.get(gl) ?? { loseContext: null, owner: null };
    this.record.owner = this;
    contexts.set(gl, this.record);
    canvas.addEventListener("webglcontextlost", this.handleContextLost);
    canvas.addEventListener("webglcontextrestored", this.handleContextRestored);
    if (gl.isContextLost()) {
      this.requestRestore();
    } else {
      this.pipeline = this.createPipeline();
    }
  }

  resize(size: ResizeInput): GridLayout {
    const width = Math.max(1, Math.round(size.width));
    const height = Math.max(1, Math.round(size.height));
    const layout = computeGridLayout({ ...size, width, height, metrics: this.metrics });
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    this.layout = layout;
    this.glow = this.options.disableGlow ? 0 : (size.render.glow ?? 0);
    if (this.glow === 0) this.releaseGlow();
    this.atlas = this.pipeline ? this.atlasFor(layout, this.pipeline) : null;
    if (this.lastBuffers) this.draw(this.lastBuffers);
    return layout;
  }

  draw(buffers: GridBuffers) {
    const { layout, atlas, pipeline } = this;
    this.lastBuffers = buffers;
    if (!layout || !atlas || !pipeline || this.gl.isContextLost()) return;

    const length = buffers.cols * buffers.rows;
    if (this.slots.length !== length) this.slots = new Uint16Array(length);
    for (let index = 0; index < length; index++) {
      this.slots[index] = atlas.slotFor(buffers.chars[index] ?? 0);
    }
    if (atlas.takeChanges()) pipeline.uploadAtlas(atlas.canvas);

    const canvasSize = { width: this.canvas.width, height: this.canvas.height };
    const glow = this.glow > 0 ? this.prepareGlow(canvasSize) : null;
    pipeline.draw(
      {
        cols: buffers.cols,
        rows: buffers.rows,
        slots: this.slots,
        fg: new Uint8Array(buffers.fg.buffer, buffers.fg.byteOffset, buffers.fg.byteLength),
        bg: new Uint8Array(buffers.bg.buffer, buffers.bg.byteOffset, buffers.bg.byteLength),
      },
      {
        canvasSize,
        box: atlas.geometry.box,
        atlasColumns: atlas.geometry.columns,
      },
      glow?.output ?? "screen",
    );
    glow?.pass.apply({
      ...canvasSize,
      cellHeight: canvasSize.height / buffers.rows,
      glow: this.glow,
    });
  }

  dispose() {
    this.canvas.removeEventListener("webglcontextlost", this.handleContextLost);
    this.canvas.removeEventListener("webglcontextrestored", this.handleContextRestored);
    this.releaseGlow();
    this.pipeline?.dispose();
    this.pipeline = null;
    this.atlas = null;
    this.lastBuffers = null;
    if (this.record.owner !== this) return;
    this.record.owner = null;
    if (this.gl.isContextLost()) {
      this.canvas.addEventListener("webglcontextrestored", releaseIfUnclaimed);
    } else {
      release(this.canvas, this.record.loseContext);
    }
  }

  private prepareGlow(size: { width: number; height: number }) {
    this.glowPass ??= new GlowPass(this.gl);
    const output = this.glowPass.sceneTarget(size);
    if (output) return { pass: this.glowPass, output };
    this.releaseGlow();
    this.glow = 0;
    return null;
  }

  private releaseGlow() {
    this.glowPass?.dispose();
    this.glowPass = null;
  }

  private rememberLoseContext() {
    this.record.loseContext ??= this.gl.getExtension("WEBGL_lose_context");
  }

  private handleContextLost = (event: Event) => {
    event.preventDefault();
    this.pipeline = null;
    this.glowPass = null;
  };

  private handleContextRestored = () => {
    this.pipeline = this.createPipeline();
    if (this.layout) this.atlas = this.createAtlas(this.layout, this.pipeline);
    if (this.lastBuffers) this.draw(this.lastBuffers);
  };

  private requestRestore() {
    setTimeout(() => {
      if (this.record.owner !== this || this.pipeline) return;
      this.record.loseContext?.restoreContext();
    }, 0);
  }

  private createPipeline(): GridPipeline {
    this.rememberLoseContext();
    const pipeline = new GridPipeline(this.gl);
    this.gl.clearColor(0, 0, 0, 1);
    this.gl.clear(this.gl.COLOR_BUFFER_BIT);
    return pipeline;
  }

  private atlasFor(layout: GridLayout, pipeline: GridPipeline): GlyphAtlas {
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
    return this.createAtlas(layout, pipeline);
  }

  private createAtlas(layout: GridLayout, pipeline: GridPipeline): GlyphAtlas {
    return new GlyphAtlas({
      box: { width: Math.ceil(layout.cellWidth), height: Math.ceil(layout.cellHeight) },
      fontSize: layout.fontSize,
      maxTextureSize: pipeline.maxTextureSize,
    });
  }
}
