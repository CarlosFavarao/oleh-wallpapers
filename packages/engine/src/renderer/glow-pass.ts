import { createTexture, linkFullScreenProgram } from "./gl-program";
import { type BlurKernel, blurKernel } from "./glow-kernel";
import { BLUR_SHADER, COMPOSITE_SHADER } from "./shaders";

export type GlowFrame = {
  width: number;
  height: number;
  cellHeight: number;
  glow: number;
};

type Size = { width: number; height: number };

type Target = { texture: WebGLTexture; framebuffer: WebGLFramebuffer };

const UNITS = { input: 4, glow: 5 } as const;
const SIGMA_IN_CELLS = 0.6;
const GAIN = 3;

function halfOf(size: Size): Size {
  return { width: Math.ceil(size.width / 2), height: Math.ceil(size.height / 2) };
}

function bindTarget(
  gl: WebGL2RenderingContext,
  framebuffer: WebGLFramebuffer,
  textures: WebGLTexture[],
) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  textures.forEach((texture, index) => {
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0 + index,
      gl.TEXTURE_2D,
      texture,
      0,
    );
  });
  gl.drawBuffers(textures.map((_, index) => gl.COLOR_ATTACHMENT0 + index));
}

export class GlowPass {
  private blurProgram: WebGLProgram;
  private compositeProgram: WebGLProgram;
  private blurUniforms: Record<
    "outputSize" | "step" | "taps" | "weights",
    WebGLUniformLocation | null
  >;
  private compositeUniforms: Record<"size" | "intensity", WebGLUniformLocation | null>;
  private scene: WebGLTexture;
  private source: WebGLTexture;
  private sceneFramebuffer: WebGLFramebuffer;
  private horizontal: Target;
  private vertical: Target;
  private blurFormat: { internalFormat: number; type: number };
  private size: Size | null = null;
  private kernel: { cellHeight: number; value: BlurKernel } | null = null;

  constructor(private gl: WebGL2RenderingContext) {
    this.blurFormat = gl.getExtension("EXT_color_buffer_float")
      ? { internalFormat: gl.RGBA16F, type: gl.HALF_FLOAT }
      : { internalFormat: gl.RGBA8, type: gl.UNSIGNED_BYTE };
    this.blurProgram = linkFullScreenProgram(gl, BLUR_SHADER);
    this.compositeProgram = linkFullScreenProgram(gl, COMPOSITE_SHADER);
    const blurUniform = (name: string) => gl.getUniformLocation(this.blurProgram, name);
    const compositeUniform = (name: string) => gl.getUniformLocation(this.compositeProgram, name);
    gl.useProgram(this.blurProgram);
    gl.uniform1i(blurUniform("uSource"), UNITS.input);
    this.blurUniforms = {
      outputSize: blurUniform("uOutputSize"),
      step: blurUniform("uStep"),
      taps: blurUniform("uTaps"),
      weights: blurUniform("uWeights"),
    };
    gl.useProgram(this.compositeProgram);
    gl.uniform1i(compositeUniform("uScene"), UNITS.input);
    gl.uniform1i(compositeUniform("uGlow"), UNITS.glow);
    this.compositeUniforms = {
      size: compositeUniform("uSize"),
      intensity: compositeUniform("uIntensity"),
    };

    this.scene = createTexture(gl, UNITS.input);
    this.source = createTexture(gl, UNITS.input, gl.LINEAR);
    this.sceneFramebuffer = gl.createFramebuffer();
    bindTarget(gl, this.sceneFramebuffer, [this.scene, this.source]);
    this.horizontal = this.createTarget();
    this.vertical = this.createTarget();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  sceneTarget(size: Size): { framebuffer: WebGLFramebuffer } | null {
    if (this.size?.width !== size.width || this.size.height !== size.height) {
      this.allocate(size);
      if (!this.complete()) return null;
    }
    return { framebuffer: this.sceneFramebuffer };
  }

  apply(frame: GlowFrame) {
    const { gl } = this;
    const half = halfOf(frame);
    const kernel = this.kernelFor(frame.cellHeight);

    gl.useProgram(this.blurProgram);
    gl.viewport(0, 0, half.width, half.height);
    gl.uniform2f(this.blurUniforms.outputSize, half.width, half.height);
    gl.uniform1i(this.blurUniforms.taps, kernel.taps);
    gl.uniform1fv(this.blurUniforms.weights, kernel.weights);
    gl.activeTexture(gl.TEXTURE0 + UNITS.input);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.horizontal.framebuffer);
    gl.bindTexture(gl.TEXTURE_2D, this.source);
    gl.uniform2f(this.blurUniforms.step, kernel.step / half.width, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.vertical.framebuffer);
    gl.bindTexture(gl.TEXTURE_2D, this.horizontal.texture);
    gl.uniform2f(this.blurUniforms.step, 0, kernel.step / half.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, frame.width, frame.height);
    gl.useProgram(this.compositeProgram);
    gl.uniform2f(this.compositeUniforms.size, frame.width, frame.height);
    gl.uniform1f(this.compositeUniforms.intensity, frame.glow * GAIN);
    gl.bindTexture(gl.TEXTURE_2D, this.scene);
    gl.activeTexture(gl.TEXTURE0 + UNITS.glow);
    gl.bindTexture(gl.TEXTURE_2D, this.vertical.texture);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    const { gl } = this;
    gl.deleteProgram(this.blurProgram);
    gl.deleteProgram(this.compositeProgram);
    for (const texture of [
      this.scene,
      this.source,
      this.horizontal.texture,
      this.vertical.texture,
    ]) {
      gl.deleteTexture(texture);
    }
    for (const framebuffer of [
      this.sceneFramebuffer,
      this.horizontal.framebuffer,
      this.vertical.framebuffer,
    ]) {
      gl.deleteFramebuffer(framebuffer);
    }
  }

  private kernelFor(cellHeight: number): BlurKernel {
    if (this.kernel?.cellHeight !== cellHeight) {
      this.kernel = { cellHeight, value: blurKernel((SIGMA_IN_CELLS * cellHeight) / 2) };
    }
    return this.kernel.value;
  }

  private complete(): boolean {
    const { gl } = this;
    const framebuffers = [
      this.sceneFramebuffer,
      this.horizontal.framebuffer,
      this.vertical.framebuffer,
    ];
    const complete = framebuffers.every((framebuffer) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return complete;
  }

  private createTarget(): Target {
    const texture = createTexture(this.gl, UNITS.input, this.gl.LINEAR);
    const framebuffer = this.gl.createFramebuffer();
    bindTarget(this.gl, framebuffer, [texture]);
    return { texture, framebuffer };
  }

  private allocate(size: Size) {
    const { gl } = this;
    const half = halfOf(size);
    gl.activeTexture(gl.TEXTURE0 + UNITS.input);
    for (const texture of [this.scene, this.source]) {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA8,
        size.width,
        size.height,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null,
      );
    }
    for (const { texture } of [this.horizontal, this.vertical]) {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        this.blurFormat.internalFormat,
        half.width,
        half.height,
        0,
        gl.RGBA,
        this.blurFormat.type,
        null,
      );
    }
    this.size = size;
  }
}
