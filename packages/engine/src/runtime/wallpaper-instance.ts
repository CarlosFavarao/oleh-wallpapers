import type { Result } from "../result";
import { err, ok } from "../result";
import { ColorResolver } from "./color-resolver";
import { clampDt, createContext, createRandom } from "./context";
import { describeError } from "./describe-error";
import { createCellInfo, type DefaultColors, drawCells } from "./draw-cells";
import type { FrameOutcome, GridShape, HostMessage, RuntimeError } from "./protocol";
import type { ResizeFunction, WallpaperModule } from "./wallpaper-module";
import type { WallpaperContext } from "./wallpaper-types";

type CellModule = Extract<WallpaperModule, { mode: "cell" }>;

export type FrameRequest = Omit<Extract<HostMessage, { type: "frame" }>, "type" | "id">;

export type FrameResult = { outcome: FrameOutcome; warnings: string[] };

export type InstanceInit = {
  shape: GridShape;
  colors: DefaultColors;
  params: FrameRequest["params"];
  moduleUrl: string;
};

export type WallpaperInstance = {
  drawFrame(request: FrameRequest): FrameResult;
};

class Instance implements WallpaperInstance {
  readonly #module: CellModule;
  readonly #defaults: DefaultColors;
  readonly #moduleUrl: string;
  readonly #random = createRandom();
  readonly #colors = new ColorResolver();
  readonly #cell = createCellInfo();
  #state: unknown;
  #cols: number;
  #rows: number;
  #time = 0;
  #frameCount = 0;
  #fresh = true;

  constructor(module: CellModule, init: InstanceInit) {
    this.#module = module;
    this.#defaults = init.colors;
    this.#moduleUrl = init.moduleUrl;
    this.#cols = init.shape.cols;
    this.#rows = init.shape.rows;
  }

  runInitialSetup(init: InstanceInit): RuntimeError | null {
    const ctx = createContext(
      { time: 0, dt: 0, frame: 0, ...init.shape, params: init.params },
      this.#random.next,
    );
    return this.#runSetup(ctx);
  }

  drawFrame(request: FrameRequest): FrameResult {
    try {
      return this.#drawFrame(request);
    } catch (thrown) {
      return this.#result({
        kind: "frame-failed",
        error: describeError(thrown, this.#moduleUrl),
      });
    }
  }

  #drawFrame(request: FrameRequest): FrameResult {
    const { buffers } = request;
    const resized = buffers.cols !== this.#cols || buffers.rows !== this.#rows;
    const resize = this.#module.resize;
    const setupNeeded = request.restart || (resized && resize === undefined);
    this.#cols = buffers.cols;
    this.#rows = buffers.rows;
    if (setupNeeded) this.#restartClock();

    const ctx = this.#nextContext(request);
    const lifecycleError = setupNeeded
      ? this.#runSetup(ctx)
      : resized && resize !== undefined
        ? this.#runResize(resize, ctx)
        : null;
    if (lifecycleError !== null)
      return this.#result({ kind: "setup-failed", error: lifecycleError });

    try {
      drawCells(
        this.#module.main,
        this.#cell,
        ctx,
        this.#state,
        buffers,
        this.#defaults,
        this.#colors,
      );
    } catch (thrown) {
      return this.#result({
        kind: "frame-failed",
        error: describeError(thrown, this.#moduleUrl),
      });
    }
    return this.#result({ kind: "drawn" });
  }

  #restartClock() {
    this.#random.reset();
    this.#time = 0;
    this.#frameCount = 0;
    this.#fresh = true;
  }

  #nextContext(request: FrameRequest): WallpaperContext {
    let dt = 0;
    if (this.#fresh) {
      this.#fresh = false;
    } else {
      dt = clampDt(request.elapsed);
      this.#time += request.elapsed;
    }
    return createContext(
      {
        time: this.#time,
        dt,
        frame: this.#frameCount++,
        cols: request.buffers.cols,
        rows: request.buffers.rows,
        aspect: request.aspect,
        params: request.params,
      },
      this.#random.next,
    );
  }

  #runSetup(ctx: WallpaperContext): RuntimeError | null {
    const setup = this.#module.setup;
    try {
      this.#state = setup === undefined ? undefined : setup(ctx);
      return null;
    } catch (thrown) {
      return describeError(thrown, this.#moduleUrl);
    }
  }

  #runResize(resize: ResizeFunction, ctx: WallpaperContext): RuntimeError | null {
    try {
      this.#state = resize(ctx, this.#state);
      return null;
    } catch (thrown) {
      return describeError(thrown, this.#moduleUrl);
    }
  }

  #result(outcome: FrameOutcome): FrameResult {
    return { outcome, warnings: this.#colors.drainWarnings() };
  }
}

export function createWallpaperInstance(
  module: CellModule,
  init: InstanceInit,
): Result<WallpaperInstance, RuntimeError> {
  try {
    const instance = new Instance(module, init);
    const error = instance.runInitialSetup(init);
    return error === null ? ok(instance) : err(error);
  } catch (thrown) {
    return err(describeError(thrown, init.moduleUrl));
  }
}
