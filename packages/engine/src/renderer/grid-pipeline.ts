import type { GridSize } from "../grid-buffers";
import { createTexture, linkFullScreenProgram } from "./gl-program";
import { GRID_GLOW_SOURCE_SHADER, GRID_SHADER } from "./shaders";

export type GridDraw = {
  canvasSize: { width: number; height: number };
  box: { width: number; height: number };
  atlasColumns: number;
};

export type GridData = GridSize & {
  slots: Uint16Array<ArrayBuffer>;
  fg: Uint8Array;
  bg: Uint8Array;
};

type TextureFormat = {
  internalFormat: number;
  format: number;
  type: number;
};

const UNITS = { atlas: 0, slots: 1, fg: 2, bg: 3 } as const;

type GridOutput = "screen" | { framebuffer: WebGLFramebuffer };

type GridProgram = {
  program: WebGLProgram;
  uniforms: Record<"size" | "grid" | "box" | "columns", WebGLUniformLocation | null>;
};

function linkGridProgram(gl: WebGL2RenderingContext, source: string): GridProgram {
  const program = linkFullScreenProgram(gl, source);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  gl.useProgram(program);
  gl.uniform1i(uniform("uAtlas"), UNITS.atlas);
  gl.uniform1i(uniform("uSlots"), UNITS.slots);
  gl.uniform1i(uniform("uFg"), UNITS.fg);
  gl.uniform1i(uniform("uBg"), UNITS.bg);
  return {
    program,
    uniforms: {
      size: uniform("uSize"),
      grid: uniform("uGrid"),
      box: uniform("uBox"),
      columns: uniform("uColumns"),
    },
  };
}

export class GridPipeline {
  private screenProgram: GridProgram;
  private glowSourceProgram: GridProgram | null = null;
  private atlasTexture: WebGLTexture;
  private slotsTexture: WebGLTexture;
  private fgTexture: WebGLTexture;
  private bgTexture: WebGLTexture;
  private dataSize: GridSize | null = null;
  readonly maxTextureSize: number;

  constructor(private gl: WebGL2RenderingContext) {
    this.maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.screenProgram = linkGridProgram(gl, GRID_SHADER);
    this.atlasTexture = createTexture(gl, UNITS.atlas);
    this.slotsTexture = createTexture(gl, UNITS.slots);
    this.fgTexture = createTexture(gl, UNITS.fg);
    this.bgTexture = createTexture(gl, UNITS.bg);
  }

  uploadAtlas(source: HTMLCanvasElement) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + UNITS.atlas);
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTexture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.R8,
      source.width,
      source.height,
      0,
      gl.RED,
      gl.UNSIGNED_BYTE,
      source,
    );
  }

  draw(data: GridData, target: GridDraw, output: GridOutput) {
    const { gl } = this;
    this.uploadGrid(data);
    const { program, uniforms } = output === "screen" ? this.screenProgram : this.glowSource();
    gl.bindFramebuffer(gl.FRAMEBUFFER, output === "screen" ? null : output.framebuffer);
    gl.viewport(0, 0, target.canvasSize.width, target.canvasSize.height);
    gl.useProgram(program);
    gl.uniform2i(uniforms.size, target.canvasSize.width, target.canvasSize.height);
    gl.uniform2i(uniforms.grid, data.cols, data.rows);
    gl.uniform2i(uniforms.box, target.box.width, target.box.height);
    gl.uniform1i(uniforms.columns, target.atlasColumns);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    const { gl } = this;
    gl.deleteProgram(this.screenProgram.program);
    if (this.glowSourceProgram) gl.deleteProgram(this.glowSourceProgram.program);
    for (const texture of [this.atlasTexture, this.slotsTexture, this.fgTexture, this.bgTexture]) {
      gl.deleteTexture(texture);
    }
  }

  private glowSource(): GridProgram {
    this.glowSourceProgram ??= linkGridProgram(this.gl, GRID_GLOW_SOURCE_SHADER);
    return this.glowSourceProgram;
  }

  private uploadGrid(data: GridData) {
    const sameSize = this.dataSize?.cols === data.cols && this.dataSize.rows === data.rows;
    this.uploadData(this.slotsTexture, UNITS.slots, data, data.slots, sameSize, {
      internalFormat: this.gl.R16UI,
      format: this.gl.RED_INTEGER,
      type: this.gl.UNSIGNED_SHORT,
    });
    const color = {
      internalFormat: this.gl.RGBA8,
      format: this.gl.RGBA,
      type: this.gl.UNSIGNED_BYTE,
    };
    this.uploadData(this.fgTexture, UNITS.fg, data, data.fg, sameSize, color);
    this.uploadData(this.bgTexture, UNITS.bg, data, data.bg, sameSize, color);
    this.dataSize = { cols: data.cols, rows: data.rows };
  }

  private uploadData(
    texture: WebGLTexture,
    unit: number,
    size: GridSize,
    pixels: ArrayBufferView,
    sameSize: boolean,
    { internalFormat, format, type }: TextureFormat,
  ) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    if (sameSize) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, size.cols, size.rows, format, type, pixels);
    } else {
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        internalFormat,
        size.cols,
        size.rows,
        0,
        format,
        type,
        pixels,
      );
    }
  }
}
