import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGridBuffers, type GridBuffers } from "../grid-buffers";
import { parseManifest } from "../manifest/manifest";
import type { HostMessage, RuntimeError } from "./protocol";
import { type StopReason, WallpaperHost } from "./wallpaper-host";

type Sent = { message: HostMessage; transfer: Transferable[] };

class FakeWorker extends EventTarget {
  sent: Sent[] = [];
  terminate = vi.fn();
  revokeUrl = vi.fn();

  postMessage(message: HostMessage, options?: { transfer: Transferable[] }) {
    this.sent.push({ message, transfer: options?.transfer ?? [] });
  }

  emit(data: unknown) {
    this.dispatchEvent(new MessageEvent("message", { data }));
  }

  fail(event: Event) {
    this.dispatchEvent(event);
  }

  get frames() {
    return this.sent.filter(({ message }) => message.type === "frame");
  }
}

const created = vi.hoisted(() => ({ workers: [] as unknown[] }));

vi.mock("./isolated-worker", () => ({
  createIsolatedWorker: () => {
    const worker = new (created.workers.shift() as new () => unknown)();
    return { worker, revokeUrl: (worker as { revokeUrl: () => void }).revokeUrl };
  },
}));

const manifest = parseManifest({
  apiVersion: 1,
  id: "fake-host",
  name: "Fake",
  version: "1.0.0",
  author: "test",
  render: { fps: 60 },
  params: {
    style: { type: "select", label: "Style", options: ["a", "b"], default: "a", restart: true },
  },
});

const SHAPE = { cols: 4, rows: 3, aspect: 0.5 };

type Animation = {
  callbacks: Map<number, FrameRequestCallback>;
  nextHandle: number;
  clock: number;
};
let animation: Animation;
let worker: FakeWorker;

function runAnimationFrame() {
  animation.clock += 1000 / 60;
  const pending = [...animation.callbacks];
  animation.callbacks.clear();
  for (const [, callback] of pending) callback(animation.clock);
}

type Harness = {
  host: WallpaperHost;
  frames: GridBuffers[];
  errors: RuntimeError[];
  warnings: string[];
  stops: StopReason[];
  log: string[];
};

function launch(overrides: Partial<ConstructorParameters<typeof WallpaperHost>[0]> = {}): Harness {
  if (!manifest.ok) throw new Error("manifest should be valid");
  const harness: Harness = {
    host: null as never,
    frames: [],
    errors: [],
    warnings: [],
    stops: [],
    log: [],
  };
  created.workers.push(
    class extends FakeWorker {
      constructor() {
        super();
        worker = this;
      }
    },
  );
  harness.host = new WallpaperHost({
    manifest: manifest.value,
    code: "export function frame() {}",
    shape: SHAPE,
    overrides: {},
    onFrame(buffers) {
      harness.log.push("frame");
      harness.frames.push(buffers);
    },
    onError: (error) => harness.errors.push(error),
    onWarning(message) {
      harness.log.push("warning");
      harness.warnings.push(message);
    },
    onStopped: (reason) => harness.stops.push(reason),
    ...overrides,
  });
  return harness;
}

function boot() {
  worker.emit({ type: "ready" });
  worker.emit({ type: "loaded" });
}

function lastRequest() {
  const request = worker.frames.at(-1);
  if (request?.message.type !== "frame") throw new Error("no frame request");
  return { ...request, message: request.message };
}

function respond(
  outcome: { kind: "drawn" } | { kind: "frame-failed"; error: RuntimeError } = { kind: "drawn" },
  extra: { id?: number; buffers?: GridBuffers; warnings?: string[] } = {},
) {
  const { message } = lastRequest();
  worker.emit({
    type: "frame",
    id: extra.id ?? message.id,
    buffers: extra.buffers ?? message.buffers,
    outcome,
    warnings: extra.warnings ?? [],
  });
}

function cycle(outcome?: { kind: "drawn" } | { kind: "frame-failed"; error: RuntimeError }) {
  runAnimationFrame();
  respond(outcome);
}

const failure = { kind: "frame-failed", error: { message: "bad", line: 1 } } as const;

let cancelled: number[];

beforeEach(() => {
  cancelled = [];
  animation = { callbacks: new Map(), nextHandle: 1, clock: 1000 };
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    const handle = animation.nextHandle++;
    animation.callbacks.set(handle, callback);
    return handle;
  });
  vi.stubGlobal("cancelAnimationFrame", (handle: number) => {
    cancelled.push(handle);
    animation.callbacks.delete(handle);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("WallpaperHost with a fake worker", () => {
  it("never transfers the delivered front buffers in the next request", () => {
    const harness = launch();
    boot();
    for (let index = 0; index < 6; index++) {
      cycle();
      const front = harness.frames.at(-1);
      expect(front).toBeDefined();
      runAnimationFrame();
      const { transfer } = lastRequest();
      const frontStorage = [front?.chars.buffer, front?.fg.buffer, front?.bg.buffer];
      for (const storage of frontStorage) expect(transfer).not.toContain(storage);
      respond();
    }
  });

  it("keeps one request in flight and none while paused", () => {
    const harness = launch();
    boot();
    runAnimationFrame();
    expect(worker.frames).toHaveLength(1);
    expect(animation.callbacks.size).toBe(0);
    runAnimationFrame();
    expect(worker.frames).toHaveLength(1);
    harness.host.pause();
    respond();
    expect(harness.frames).toHaveLength(1);
    expect(animation.callbacks.size).toBe(0);
    harness.host.resume();
    expect(animation.callbacks.size).toBe(1);
  });

  it("pauses before the load finishes", () => {
    const harness = launch();
    harness.host.pause();
    boot();
    expect(animation.callbacks.size).toBe(0);
    harness.host.resume();
    expect(animation.callbacks.size).toBe(1);
  });

  it("delivers a frame that was in flight when the pause came", () => {
    const harness = launch();
    boot();
    runAnimationFrame();
    harness.host.pause();
    respond();
    expect(harness.frames).toHaveLength(1);
    expect(animation.callbacks.size).toBe(0);
  });

  it.each([
    ["dispose", (harness: Harness) => harness.host.dispose()],
    [
      "protocol violation",
      (_: Harness) => {
        worker.emit({ type: "nonsense" });
      },
    ],
    [
      "load failure",
      (_: Harness) => worker.emit({ type: "load-failed", error: { message: "x", line: null } }),
    ],
  ])("releases the worker, the url and the animation frame on %s", (_name, trigger) => {
    const harness = launch();
    boot();
    expect(animation.callbacks.size).toBe(1);
    const handles = [...animation.callbacks.keys()];
    trigger(harness);
    expect(worker.terminate).toHaveBeenCalledTimes(1);
    expect(worker.revokeUrl).toHaveBeenCalled();
    expect(cancelled).toEqual(handles);
  });

  it("stops a request that passes its deadline and releases everything", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const harness = launch();
      boot();
      runAnimationFrame();
      const handles = [...animation.callbacks.keys()];
      vi.advanceTimersByTime(2000);
      expect(harness.stops).toEqual([{ kind: "stuck", during: "frame" }]);
      expect(worker.terminate).toHaveBeenCalledTimes(1);
      expect(worker.revokeUrl).toHaveBeenCalled();
      expect(cancelled).toEqual(handles);
    } finally {
      vi.useRealTimers();
    }
  });

  it("stops a load that passes 10 seconds", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const harness = launch();
      worker.emit({ type: "ready" });
      vi.advanceTimersByTime(9999);
      expect(harness.stops).toEqual([]);
      vi.advanceTimersByTime(1);
      expect(harness.stops).toEqual([{ kind: "stuck", during: "load" }]);
      expect(worker.terminate).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  describe.each([
    ["invalid schema", () => worker.emit({ type: "frame", id: 0 })],
    ["a wrong id", () => respond({ kind: "drawn" }, { id: 99 })],
    [
      "a wrong size",
      () => respond({ kind: "drawn" }, { buffers: createGridBuffers({ cols: 5, rows: 3 }) }),
    ],
    ["a message out of turn", () => worker.emit({ type: "loaded" })],
    ["a frame nobody asked for", () => worker.emit({ type: "frame", id: 0 })],
  ])("protocol violation on %s", (_name, misbehave) => {
    it("stops once, terminates and emits nothing more", () => {
      const harness = launch();
      boot();
      runAnimationFrame();
      misbehave();
      expect(harness.stops).toEqual([{ kind: "protocol-violation" }]);
      expect(worker.terminate).toHaveBeenCalledTimes(1);
      respond();
      expect(harness.stops).toHaveLength(1);
      expect(harness.frames).toEqual([]);
    });
  });

  it("accepts 40 warnings of any kind and treats the next one as a violation", () => {
    const harness = launch();
    boot();
    runAnimationFrame();
    respond({ kind: "drawn" }, { warnings: new Array(20).fill("color") });
    for (let index = 0; index < 20; index++) {
      worker.emit({ type: "uncaught", message: `e${index}` });
    }
    expect(harness.warnings).toHaveLength(40);
    expect(harness.stops).toEqual([]);
    worker.emit({ type: "uncaught", message: "one too many" });
    expect(harness.stops).toEqual([{ kind: "protocol-violation" }]);
    expect(harness.warnings).toHaveLength(40);
  });

  it("stops a worker that hides extra data in a valid frame", () => {
    const warnings = Object.assign(["w"], { extra: 1 });
    const buffers = Object.assign(createGridBuffers(SHAPE), { extra: 1 });
    for (const hidden of [{ warnings }, { buffers }]) {
      const harness = launch();
      boot();
      runAnimationFrame();
      respond({ kind: "drawn" }, hidden);
      expect(harness.stops).toEqual([{ kind: "protocol-violation" }]);
      expect(harness.frames).toEqual([]);
    }
  });

  it("rejects an uncaught report before ready", () => {
    const harness = launch();
    worker.emit({ type: "uncaught", message: "early" });
    expect(harness.stops).toEqual([{ kind: "protocol-violation" }]);
  });

  it("fails the load when the worker errors or reports a failure before ready", () => {
    const first = launch();
    worker.fail(new ErrorEvent("error", { message: "import failed" }));
    expect(first.stops).toEqual([
      { kind: "load-failed", error: { message: "import failed", line: null } },
    ]);
    const second = launch();
    worker.fail(new Event("error"));
    expect(second.stops[0]?.kind).toBe("load-failed");
    const third = launch();
    worker.emit({ type: "load-failed", error: { message: "scope", line: null } });
    expect(third.stops).toEqual([{ kind: "load-failed", error: { message: "scope", line: null } }]);
  });

  it("treats a worker error after ready as a protocol violation", () => {
    const harness = launch();
    boot();
    worker.fail(new ErrorEvent("error", { message: "late" }));
    expect(harness.stops).toEqual([{ kind: "protocol-violation" }]);
  });

  it("calls onFrame before onWarning", () => {
    const harness = launch();
    boot();
    runAnimationFrame();
    respond({ kind: "drawn" }, { warnings: ["w"] });
    expect(harness.log).toEqual(["frame", "warning"]);
  });

  it("stops at the 30th error even when onError throws", () => {
    const reported: string[] = [];
    const collect = (event: ErrorEvent) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      reported.push(event.message);
    };
    window.addEventListener("error", collect, { capture: true });
    try {
      const harness = launch({
        onError() {
          throw new Error("consumer bug");
        },
      });
      boot();
      for (let index = 0; index < 30; index++) cycle(failure);
      expect(reported).toHaveLength(30);
      expect(reported.every((message) => message.includes("consumer bug"))).toBe(true);
      expect(harness.stops).toEqual([
        { kind: "too-many-errors", error: { message: "bad", line: 1 } },
      ]);
      expect(worker.terminate).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener("error", collect, { capture: true });
    }
  });

  it("reports a stop only once", () => {
    const harness = launch();
    boot();
    worker.emit({ type: "load-failed", error: { message: "x", line: null } });
    worker.emit({ type: "load-failed", error: { message: "y", line: null } });
    harness.host.dispose();
    expect(harness.stops).toHaveLength(1);
  });

  it("does not report a stop for dispose", () => {
    const harness = launch();
    boot();
    harness.host.dispose();
    expect(harness.stops).toEqual([]);
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });
});
