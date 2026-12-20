import type { GridSize } from "../grid-buffers";
import { FRAGMENT_SHADER, VERTEX_SHADER } from "./shaders";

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

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Could not create shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(`Shader compile failed: ${gl.getShaderInfoLog(shader)}`);
  }
  return shader;
}

function link(gl: WebGL2RenderingContext): WebGLProgram {
  const program = gl.createProgram();
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`Program link failed: ${gl.getProgramInfoLog(program)}`);
  }
  return program;
}

function createTexture(gl: WebGL2RenderingContext, unit: number): WebGLTexture {
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

const UNITS = { atlas: 0, slots: 1, fg: 2, bg: 3 } as const;

export class GridPipeline {
  private program: WebGLProgram;
  private atlasTexture: WebGLTexture;
  private slotsTexture: WebGLTexture;
  private fgTexture: WebGLTexture;
  private bgTexture: WebGLTexture;
  private dataSize: GridSize | null = null;
  private uniforms: Record<"size" | "grid" | "box" | "columns", WebGLUniformLocation | null>;
  readonly maxTextureSize: number;

  constructor(private gl: WebGL2RenderingContext) {
    this.maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.program = link(gl);
    this.atlasTexture = createTexture(gl, UNITS.atlas);
    this.slotsTexture = createTexture(gl, UNITS.slots);
    this.fgTexture = createTexture(gl, UNITS.fg);
    this.bgTexture = createTexture(gl, UNITS.bg);
    gl.useProgram(this.program);
    this.uniforms = {
      size: this.uniform("uSize"),
      grid: this.uniform("uGrid"),
      box: this.uniform("uBox"),
      columns: this.uniform("uColumns"),
    };
    gl.uniform1i(this.uniform("uAtlas"), UNITS.atlas);
    gl.uniform1i(this.uniform("uSlots"), UNITS.slots);
    gl.uniform1i(this.uniform("uFg"), UNITS.fg);
    gl.uniform1i(this.uniform("uBg"), UNITS.bg);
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

  draw(data: GridData, target: GridDraw) {
    const { gl } = this;
    this.uploadGrid(data);
    gl.viewport(0, 0, target.canvasSize.width, target.canvasSize.height);
    gl.useProgram(this.program);
    gl.uniform2i(this.uniforms.size, target.canvasSize.width, target.canvasSize.height);
    gl.uniform2i(this.uniforms.grid, data.cols, data.rows);
    gl.uniform2i(this.uniforms.box, target.box.width, target.box.height);
    gl.uniform1i(this.uniforms.columns, target.atlasColumns);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    const { gl } = this;
    gl.deleteProgram(this.program);
    for (const texture of [this.atlasTexture, this.slotsTexture, this.fgTexture, this.bgTexture]) {
      gl.deleteTexture(texture);
    }
  }

  private uniform(name: string): WebGLUniformLocation | null {
    return this.gl.getUniformLocation(this.program, name);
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
