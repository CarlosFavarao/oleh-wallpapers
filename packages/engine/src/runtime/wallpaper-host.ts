import { hexColorToNumber } from "../color";
import type { GridBuffers } from "../grid-buffers";
import { type Manifest, type ParamValues, resolveParams } from "../manifest/manifest";
import type { Sprite } from "../sprite/sprite";
import { BufferExchange } from "./buffer-exchange";
import { createFrameClock } from "./frame-clock";
import { createIsolatedWorker, type IsolatedWorker } from "./isolated-worker";
import {
  type GridShape,
  type HostMessage,
  MAX_MESSAGE_LENGTH,
  MAX_UNCAUGHT_REPORTS,
  MAX_WARNINGS,
  type RuntimeError,
  type WorkerMessage,
  workerMessageSchema,
} from "./protocol";
import { createWatchdog } from "./watchdog";

export type StopReason =
  | { kind: "load-failed"; error: RuntimeError }
  | { kind: "too-many-errors"; error: RuntimeError }
  | { kind: "stuck"; during: "load" | "frame" }
  | { kind: "protocol-violation" };

export type WallpaperHostOptions = {
  manifest: Manifest;
  code: string;
  shape: GridShape;
  overrides: Record<string, unknown>;
  sprites?: readonly Sprite[];
  onFrame(buffers: GridBuffers): void;
  onError(error: RuntimeError): void;
  onWarning(message: string): void;
  onStopped(reason: StopReason): void;
};

const MAX_CONSECUTIVE_ERRORS = 30;
const UNKNOWN_WORKER_ERROR = "The worker failed to start";

type InFlight = { id: number; cols: number; rows: number };

type Playback =
  | { kind: "paused" }
  | { kind: "ticking"; rafId: number }
  | { kind: "in-flight"; request: InFlight }
  | { kind: "in-flight-paused"; request: InFlight };

type HostState =
  | { kind: "awaiting-ready"; afterLoad: "play" | "pause" }
  | { kind: "awaiting-loaded"; afterLoad: "play" | "pause" }
  | { kind: "running"; playback: Playback }
  | { kind: "closed" };

type FrameWorkerMessage = Extract<WorkerMessage, { type: "frame" }>;

export class WallpaperHost {
  readonly #options: WallpaperHostOptions;
  readonly #isolated: IsolatedWorker;
  readonly #listeners = new AbortController();
  readonly #clock;
  readonly #watchdog;
  #state: HostState = { kind: "awaiting-ready", afterLoad: "play" };
  #params: ParamValues;
  readonly #buffers: BufferExchange;
  #nextId = 0;
  #restartPending = false;
  #consecutiveErrors = 0;
  #warningCount = 0;

  constructor(options: WallpaperHostOptions) {
    this.#options = options;
    this.#params = resolveParams(options.manifest, options.overrides);
    this.#buffers = new BufferExchange(options.shape);
    this.#clock = createFrameClock(options.manifest.render.fps);
    this.#watchdog = createWatchdog((during) => this.#stop({ kind: "stuck", during }));
    this.#isolated = createIsolatedWorker();
    const { worker } = this.#isolated;
    const { signal } = this.#listeners;
    worker.addEventListener("message", (event) => this.#onMessage(event.data), { signal });
    worker.addEventListener("messageerror", () => this.#stop({ kind: "protocol-violation" }), {
      signal,
    });
    worker.addEventListener("error", (event) => this.#onWorkerError(event), { signal });
    this.#watchdog.arm("load");
  }

  pause() {
    const state = this.#state;
    if (state.kind === "awaiting-ready" || state.kind === "awaiting-loaded") {
      this.#state = { ...state, afterLoad: "pause" };
      return;
    }
    if (state.kind !== "running") return;
    const { playback } = state;
    if (playback.kind === "ticking") {
      cancelAnimationFrame(playback.rafId);
      this.#clock.pause(performance.now());
      this.#setPlayback({ kind: "paused" });
    } else if (playback.kind === "in-flight") {
      this.#clock.pause(performance.now());
      this.#setPlayback({ kind: "in-flight-paused", request: playback.request });
    }
  }

  resume() {
    const state = this.#state;
    if (state.kind === "awaiting-ready" || state.kind === "awaiting-loaded") {
      this.#state = { ...state, afterLoad: "play" };
      return;
    }
    if (state.kind !== "running") return;
    const { playback } = state;
    if (playback.kind === "paused") {
      this.#clock.resume(performance.now());
      this.#setPlayback(this.#scheduleTick());
    } else if (playback.kind === "in-flight-paused") {
      this.#clock.resume(performance.now());
      this.#setPlayback({ kind: "in-flight", request: playback.request });
    }
  }

  resize(shape: GridShape) {
    if (this.#state.kind === "closed") return;
    this.#buffers.resize(shape);
  }

  setParams(overrides: Record<string, unknown>) {
    if (this.#state.kind === "closed") return;
    const next = resolveParams(this.#options.manifest, overrides);
    for (const [key, spec] of Object.entries(this.#options.manifest.params)) {
      if (spec.restart && !Object.is(next[key], this.#params[key])) this.#restartPending = true;
    }
    this.#params = next;
  }

  dispose() {
    this.#release();
  }

  #isClosed(): boolean {
    return this.#state.kind === "closed";
  }

  #setPlayback(playback: Playback) {
    this.#state = { kind: "running", playback };
  }

  #scheduleTick(): Playback {
    return { kind: "ticking", rafId: requestAnimationFrame((now) => this.#onTick(now)) };
  }

  #onTick(now: number) {
    const state = this.#state;
    if (state.kind !== "running" || state.playback.kind !== "ticking") return;
    const elapsed = this.#clock.tick(now);
    if (elapsed === null) this.#setPlayback(this.#scheduleTick());
    else this.#sendFrame(elapsed);
  }

  #sendFrame(elapsed: number) {
    const buffers = this.#buffers.checkout();
    const id = this.#nextId++;
    const message: HostMessage = {
      type: "frame",
      id,
      elapsed,
      aspect: this.#buffers.shape.aspect,
      params: this.#params,
      restart: this.#restartPending,
      buffers,
    };
    this.#restartPending = false;
    this.#setPlayback({
      kind: "in-flight",
      request: { id, cols: buffers.cols, rows: buffers.rows },
    });
    this.#watchdog.arm("frame");
    this.#isolated.worker.postMessage(message, {
      transfer: [buffers.chars.buffer, buffers.fg.buffer, buffers.bg.buffer],
    });
  }

  #onMessage(data: unknown) {
    const parsed = workerMessageSchema.safeParse(data);
    if (!parsed.success) return this.#stop({ kind: "protocol-violation" });
    const message = parsed.data;
    const state = this.#state;
    if (message.type === "ready" && state.kind === "awaiting-ready") {
      return this.#onReady(state.afterLoad);
    }
    if (message.type === "loaded" && state.kind === "awaiting-loaded") {
      return this.#onLoaded(state.afterLoad);
    }
    if (
      message.type === "load-failed" &&
      (state.kind === "awaiting-ready" || state.kind === "awaiting-loaded")
    ) {
      return this.#stop({ kind: "load-failed", error: message.error });
    }
    if (message.type === "uncaught" && state.kind !== "awaiting-ready") {
      return this.#warn(message.message);
    }
    if (message.type === "frame" && state.kind === "running") {
      const { playback } = state;
      if (playback.kind === "in-flight" || playback.kind === "in-flight-paused") {
        return this.#onFrameResult(message, playback);
      }
    }
    this.#stop({ kind: "protocol-violation" });
  }

  #onReady(afterLoad: "play" | "pause") {
    this.#isolated.revokeUrl();
    this.#state = { kind: "awaiting-loaded", afterLoad };
    const { manifest, code } = this.#options;
    const message: HostMessage = {
      type: "load",
      code,
      shape: this.#buffers.shape,
      colors: {
        fg: hexColorToNumber(manifest.render.foreground),
        bg: hexColorToNumber(manifest.render.background),
      },
      params: this.#params,
      sprites: [...(this.#options.sprites ?? [])],
    };
    this.#isolated.worker.postMessage(message);
  }

  #onLoaded(afterLoad: "play" | "pause") {
    this.#watchdog.disarm();
    this.#setPlayback(afterLoad === "play" ? this.#scheduleTick() : { kind: "paused" });
  }

  #onFrameResult(message: FrameWorkerMessage, playback: Extract<Playback, { request: InFlight }>) {
    const { request } = playback;
    const { buffers, outcome } = message;
    if (
      message.id !== request.id ||
      buffers.cols !== request.cols ||
      buffers.rows !== request.rows
    ) {
      return this.#stop({ kind: "protocol-violation" });
    }
    this.#watchdog.disarm();
    if (outcome.kind === "setup-failed") {
      return this.#stop({ kind: "load-failed", error: outcome.error });
    }
    this.#buffers.accept(buffers, outcome.kind === "drawn");
    this.#consecutiveErrors = outcome.kind === "drawn" ? 0 : this.#consecutiveErrors + 1;
    this.#setPlayback(playback.kind === "in-flight" ? this.#scheduleTick() : { kind: "paused" });
    this.#deliver(message);
  }

  #deliver({ buffers, outcome, warnings }: FrameWorkerMessage) {
    const tooManyErrors = this.#consecutiveErrors >= MAX_CONSECUTIVE_ERRORS;
    try {
      if (outcome.kind === "drawn") this.#options.onFrame(buffers);
      else if (outcome.kind === "frame-failed") this.#options.onError(outcome.error);
    } finally {
      for (const warning of warnings) {
        if (this.#isClosed()) break;
        this.#warn(warning);
      }
      if (tooManyErrors && outcome.kind === "frame-failed") {
        this.#stop({ kind: "too-many-errors", error: outcome.error });
      }
    }
  }

  #warn(message: string) {
    this.#warningCount++;
    if (this.#warningCount > MAX_WARNINGS + MAX_UNCAUGHT_REPORTS) {
      this.#stop({ kind: "protocol-violation" });
      return;
    }
    this.#options.onWarning(message);
  }

  #onWorkerError(event: Event) {
    event.preventDefault();
    const state = this.#state.kind;
    if (state === "awaiting-ready") {
      const message = event instanceof ErrorEvent ? event.message : UNKNOWN_WORKER_ERROR;
      this.#stop({
        kind: "load-failed",
        error: { message: message.slice(0, MAX_MESSAGE_LENGTH), line: null },
      });
    } else {
      this.#stop({ kind: "protocol-violation" });
    }
  }

  #stop(reason: StopReason) {
    if (this.#state.kind === "closed") return;
    this.#release();
    this.#options.onStopped(reason);
  }

  #release() {
    const state = this.#state;
    if (state.kind === "closed") return;
    this.#state = { kind: "closed" };
    if (state.kind === "running" && state.playback.kind === "ticking") {
      cancelAnimationFrame(state.playback.rafId);
    }
    this.#watchdog.disarm();
    this.#listeners.abort();
    this.#isolated.worker.terminate();
    this.#isolated.revokeUrl();
  }
}
