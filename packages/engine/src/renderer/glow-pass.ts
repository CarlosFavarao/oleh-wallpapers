import { createTexture, linkFullScreenProgram } from "./gl-program";
import { type BlurKernel, blurKernel, MAX_WIDE_LEVELS, wideBloom } from "./glow-kernel";
import {
  BLUR_SHADER,
  BRIGHT_SHADER,
  COMPOSITE_SHADER,
  DOWNSAMPLE_SHADER,
  UPSAMPLE_SHADER,
  WIDE_RESOLVE_SHADER,
} from "./shaders";

export type GlowFrame = {
  width: number;
  height: number;
  cellHeight: number;
  glow: number;
};

type Size = { width: number; height: number };

type Target = { texture: WebGLTexture; framebuffer: WebGLFramebuffer; size: Size };

type WideChain = { feed: Target; bridge: Target; halo: [Target, ...Target[]]; density: Target };

type ShortHaloKernels = { cellHeight: number; horizontal: BlurKernel; vertical: BlurKernel };

type Locate = (name: string) => WebGLUniformLocation | null;

type Pass<Uniforms> = { program: WebGLProgram; uniforms: Uniforms };

const UNITS = { input: 4, glow: 5, density: 6 } as const;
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

function linkPass<Uniforms>(
  gl: WebGL2RenderingContext,
  source: string,
  locateAll: (locate: Locate) => Uniforms,
): Pass<Uniforms> {
  const program = linkFullScreenProgram(gl, source);
  const locate: Locate = (name) => gl.getUniformLocation(program, name);
  gl.useProgram(program);
  gl.uniform1i(locate("uSource"), UNITS.input);
  return { program, uniforms: locateAll(locate) };
}

function resampleUniforms(locate: Locate) {
  return { outputSize: locate("uOutputSize"), texel: locate("uTexel") };
}

export class GlowPass {
  private blur;
  private bright;
  private downsample;
  private upsample;
  private resolve;
  private composite;
  private scene: WebGLTexture;
  private source: WebGLTexture;
  private sceneFramebuffer: WebGLFramebuffer;
  private horizontal: Target;
  private vertical: Target;
  private wide: WideChain;
  private blurFormat: { internalFormat: number; type: number };
  private size: Size | null = null;
  private kernels: ShortHaloKernels | null = null;

  constructor(private gl: WebGL2RenderingContext) {
    this.blurFormat = gl.getExtension("EXT_color_buffer_float")
      ? { internalFormat: gl.RGBA16F, type: gl.HALF_FLOAT }
      : { internalFormat: gl.RGBA8, type: gl.UNSIGNED_BYTE };
    this.blur = linkPass(gl, BLUR_SHADER, (locate) => ({
      outputSize: locate("uOutputSize"),
      step: locate("uStep"),
      taps: locate("uTaps"),
      offsets: locate("uOffsets"),
      weights: locate("uWeights"),
    }));
    this.bright = linkPass(gl, BRIGHT_SHADER, (locate) => ({ limit: locate("uLimit") }));
    this.downsample = linkPass(gl, DOWNSAMPLE_SHADER, resampleUniforms);
    this.upsample = linkPass(gl, UPSAMPLE_SHADER, (locate) => ({
      ...resampleUniforms(locate),
      weight: locate("uWeight"),
    }));
    this.resolve = linkPass(gl, WIDE_RESOLVE_SHADER, (locate) => {
      gl.uniform1i(locate("uDensity"), UNITS.density);
      return { ...resampleUniforms(locate), gain: locate("uGain") };
    });
    this.composite = linkPass(gl, COMPOSITE_SHADER, (locate) => {
      gl.uniform1i(locate("uScene"), UNITS.input);
      gl.uniform1i(locate("uGlow"), UNITS.glow);
      return { size: locate("uSize"), intensity: locate("uIntensity") };
    });

    this.scene = createTexture(gl, UNITS.input);
    this.source = createTexture(gl, UNITS.input, gl.LINEAR);
    this.sceneFramebuffer = gl.createFramebuffer();
    bindTarget(gl, this.sceneFramebuffer, [this.scene, this.source]);
    this.horizontal = this.createTarget();
    this.vertical = this.createTarget();
    this.wide = {
      feed: this.createTarget(),
      bridge: this.createTarget(),
      halo: [
        this.createTarget(),
        ...Array.from({ length: MAX_WIDE_LEVELS - 1 }, () => this.createTarget()),
      ],
      density: this.createTarget(),
    };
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
    const { gl, composite } = this;
    gl.activeTexture(gl.TEXTURE0 + UNITS.input);
    this.drawShortHalo(frame);
    this.addWideHalo(frame);

    gl.useProgram(composite.program);
    gl.uniform2f(composite.uniforms.size, frame.width, frame.height);
    gl.uniform1f(composite.uniforms.intensity, frame.glow * GAIN);
    gl.activeTexture(gl.TEXTURE0 + UNITS.glow);
    gl.bindTexture(gl.TEXTURE_2D, this.vertical.texture);
    gl.activeTexture(gl.TEXTURE0 + UNITS.input);
    this.drawPass(null, frame, this.scene);
  }

  dispose() {
    const { gl } = this;
    for (const pass of [
      this.blur,
      this.bright,
      this.downsample,
      this.upsample,
      this.resolve,
      this.composite,
    ]) {
      gl.deleteProgram(pass.program);
    }
    gl.deleteTexture(this.scene);
    gl.deleteTexture(this.source);
    gl.deleteFramebuffer(this.sceneFramebuffer);
    for (const target of this.targets()) {
      gl.deleteTexture(target.texture);
      gl.deleteFramebuffer(target.framebuffer);
    }
  }

  private drawShortHalo(frame: GlowFrame) {
    const { gl, horizontal, vertical } = this;
    const kernels = this.kernelsFor(frame.cellHeight);
    gl.useProgram(this.blur.program);
    this.blurInto(horizontal, this.source, kernels.horizontal, [1 / frame.width, 0]);
    this.blurInto(vertical, horizontal.texture, kernels.vertical, [0, 1 / vertical.size.height]);
  }

  private blurInto(
    target: Target,
    input: WebGLTexture,
    kernel: BlurKernel,
    [stepX, stepY]: [number, number],
  ) {
    const { gl, blur } = this;
    gl.uniform2f(blur.uniforms.outputSize, target.size.width, target.size.height);
    gl.uniform2f(blur.uniforms.step, stepX, stepY);
    gl.uniform1i(blur.uniforms.taps, kernel.taps);
    gl.uniform1fv(blur.uniforms.offsets, kernel.offsets);
    gl.uniform1fv(blur.uniforms.weights, kernel.weights);
    this.drawPass(target.framebuffer, target.size, input);
  }

  private addWideHalo(frame: GlowFrame) {
    const { gl, bright, downsample, upsample, resolve, wide } = this;
    const { levels, falloff, gain } = wideBloom(frame.cellHeight);
    const { feed, bridge, halo, density } = wide;
    const [finest] = halo;

    gl.useProgram(bright.program);
    gl.uniform2i(bright.uniforms.limit, frame.width - 1, frame.height - 1);
    this.drawPass(feed.framebuffer, feed.size, this.source);

    gl.useProgram(downsample.program);
    this.wideChain().reduce((from, to) => {
      this.resample(downsample.uniforms, from, to);
      return to;
    });

    gl.useProgram(upsample.program);
    gl.uniform1f(upsample.uniforms.weight, falloff);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    halo.slice(0, levels).reduceRight((from, to) => {
      this.resample(upsample.uniforms, from, to);
      return to;
    });
    gl.disable(gl.BLEND);
    gl.uniform1f(upsample.uniforms.weight, 1);
    [feed, bridge, finest].reduceRight((from, to) => {
      this.resample(upsample.uniforms, from, to);
      return to;
    });

    gl.useProgram(resolve.program);
    gl.uniform1f(resolve.uniforms.gain, gain);
    gl.activeTexture(gl.TEXTURE0 + UNITS.density);
    gl.bindTexture(gl.TEXTURE_2D, density.texture);
    gl.activeTexture(gl.TEXTURE0 + UNITS.input);
    gl.enable(gl.BLEND);
    this.resample(resolve.uniforms, feed, this.vertical);
    gl.disable(gl.BLEND);
  }

  private resample(uniforms: ReturnType<typeof resampleUniforms>, from: Target, to: Target) {
    const { gl } = this;
    gl.uniform2f(uniforms.outputSize, to.size.width, to.size.height);
    gl.uniform2f(uniforms.texel, 1 / from.size.width, 1 / from.size.height);
    this.drawPass(to.framebuffer, to.size, from.texture);
  }

  private drawPass(framebuffer: WebGLFramebuffer | null, size: Size, input: WebGLTexture) {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.viewport(0, 0, size.width, size.height);
    gl.bindTexture(gl.TEXTURE_2D, input);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private kernelsFor(cellHeight: number): ShortHaloKernels {
    if (this.kernels?.cellHeight !== cellHeight) {
      const sigma = SIGMA_IN_CELLS * cellHeight;
      this.kernels = {
        cellHeight,
        horizontal: blurKernel(sigma),
        vertical: blurKernel(sigma / 2),
      };
    }
    return this.kernels;
  }

  private targets(): Target[] {
    return [this.horizontal, this.vertical, ...this.wideChain()];
  }

  private wideChain(): Target[] {
    const { feed, bridge, halo, density } = this.wide;
    return [feed, bridge, ...halo, density];
  }

  private complete(): boolean {
    const { gl } = this;
    const framebuffers = [
      this.sceneFramebuffer,
      ...this.targets().map((target) => target.framebuffer),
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
    return { texture, framebuffer, size: { width: 1, height: 1 } };
  }

  private allocate(size: Size) {
    const { gl } = this;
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
    const half = halfOf(size);
    this.horizontal.size = half;
    this.vertical.size = half;
    let level = halfOf(half);
    for (const target of this.wideChain()) {
      target.size = level;
      level = halfOf(level);
    }
    for (const target of this.targets()) {
      gl.bindTexture(gl.TEXTURE_2D, target.texture);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        this.blurFormat.internalFormat,
        target.size.width,
        target.size.height,
        0,
        gl.RGBA,
        this.blurFormat.type,
        null,
      );
    }
    this.size = size;
  }
}
