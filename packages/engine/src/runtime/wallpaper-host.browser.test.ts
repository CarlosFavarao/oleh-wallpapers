import { afterEach, describe, expect, it, vi } from "vitest";
import type { GridBuffers } from "../grid-buffers";
import { parseManifest } from "../manifest/manifest";
import type { RuntimeError } from "./protocol";
import { FORBIDDEN_GLOBALS } from "./scope-cleanup";
import { type StopReason, WallpaperHost } from "./wallpaper-host";

const SHAPE = { cols: 4, rows: 3, aspect: 0.5 };

const MANIFEST = parseManifest({
  apiVersion: 1,
  id: "host-test",
  name: "Host test",
  version: "1.0.0",
  author: "test",
  render: { fps: 60 },
  params: {
    speed: { type: "number", label: "Speed", min: 0, max: 10, default: 1 },
    style: {
      type: "select",
      label: "Style",
      options: ["thin", "heavy"],
      default: "thin",
      restart: true,
    },
  },
});

type FrameSnapshot = { cols: number; rows: number; first: number; second: number };

type Records = {
  frames: FrameSnapshot[];
  buffers: GridBuffers[];
  errors: RuntimeError[];
  warnings: string[];
  stops: StopReason[];
};

type Session = Records & { host: WallpaperHost };

const hosts: WallpaperHost[] = [];

function busyWarning() {
  const deadline = performance.now() + 1;
  while (performance.now() < deadline);
}

function start(
  code: string,
  overrides: Record<string, unknown> = {},
  onWarning: (message: string) => void = () => {},
  shape = SHAPE,
): Session {
  if (!MANIFEST.ok) throw new Error("test manifest should be valid");
  const records: Records = { frames: [], buffers: [], errors: [], warnings: [], stops: [] };
  const host = new WallpaperHost({
    manifest: MANIFEST.value,
    code,
    shape,
    overrides,
    onFrame(buffers) {
      records.buffers.push(buffers);
      records.frames.push({
        cols: buffers.cols,
        rows: buffers.rows,
        first: buffers.chars[0] ?? 0,
        second: buffers.chars[1] ?? 0,
      });
    },
    onError: (error) => records.errors.push(error),
    onWarning(message) {
      records.warnings.push(message);
      onWarning(message);
    },
    onStopped: (reason) => records.stops.push(reason),
  });
  hosts.push(host);
  return { ...records, host };
}

const TIME_IN_FIRST_CELL = `export function frame(ctx, state, grid) { grid.chars[0] = Math.round(ctx.time * 1000); }`;

function until(check: () => void, options: { timeout?: number; interval?: number } = {}) {
  return vi.waitFor(check, { timeout: 5000, ...options });
}

function waitForFrames(session: Session, count: number) {
  return until(() => expect(session.frames.length).toBeGreaterThanOrEqual(count));
}

function waitForStop(session: Session, timeout: number) {
  return until(() => expect(session.stops).toHaveLength(1), { timeout, interval: 50 });
}

function pauseAtFrame(session: Session, count: number) {
  const original = session.buffers;
  const push = original.push.bind(original);
  original.push = (...items) => {
    const length = push(...items);
    if (length === count) session.host.pause();
    return length;
  };
}

afterEach(() => {
  for (const host of hosts.splice(0)) host.dispose();
  vi.restoreAllMocks();
});

describe("WallpaperHost", () => {
  it("delivers frames while time grows", async () => {
    const session = start(TIME_IN_FIRST_CELL);
    await waitForFrames(session, 8);
    const times = session.frames.map((frame) => frame.first);
    expect(times[0]).toBe(0);
    expect(times.at(-1)).toBeGreaterThan(0);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(session.frames.every((frame) => frame.cols === 4 && frame.rows === 3)).toBe(true);
    expect(session.stops).toEqual([]);
  });

  it("keeps the last delivered buffers valid and intact", async () => {
    const session = start(TIME_IN_FIRST_CELL);
    pauseAtFrame(session, 4);
    await until(() => expect(session.frames.length).toBe(4));
    await new Promise((resolve) => setTimeout(resolve, 200));
    const front = session.buffers.at(-1);
    expect(front?.chars.length).toBe(12);
    expect(front?.chars[0]).toBe(session.frames[3]?.first);
    expect(front?.chars[0]).toBeGreaterThan(0);
  });

  it("stops a frame that never returns while the page stays responsive", async () => {
    const session = start(`export function frame(ctx) { if (ctx.frame >= 2) { while (true) {} } }`);
    let pageTicks = 0;
    const interval = setInterval(() => pageTicks++, 50);
    try {
      await waitForStop(session, 6000);
    } finally {
      clearInterval(interval);
    }
    expect(session.stops).toEqual([{ kind: "stuck", during: "frame" }]);
    expect(pageTicks).toBeGreaterThan(20);
  }, 10_000);

  it("stops a setup that never returns", async () => {
    const session = start(`export function setup() { while (true) {} } export function frame() {}`);
    await waitForStop(session, 15_000);
    expect(session.stops).toEqual([{ kind: "stuck", during: "load" }]);
    expect(session.frames).toEqual([]);
  }, 20_000);

  it("hides network, storage, messaging, font and worker APIs from the wallpaper", async () => {
    const session = start(`
      const names = ${JSON.stringify(FORBIDDEN_GLOBALS)};
      export function frame() {
        const visible = names.filter(
          (name) => typeof globalThis[name] !== "undefined" || typeof self[name] !== "undefined",
        );
        throw new Error(JSON.stringify({ checked: names.length, visible }));
      }
    `);
    await until(() => expect(session.errors.length).toBeGreaterThan(0));
    expect(JSON.parse(session.errors[0]?.message ?? "{}")).toEqual({
      checked: FORBIDDEN_GLOBALS.length,
      visible: [],
    });
    expect(FORBIDDEN_GLOBALS).toEqual(expect.arrayContaining(["FontFace", "fonts"]));
  });

  it("reports an exception in frame with its line and keeps the last good frame", async () => {
    const session = start(
      `export function frame(ctx, state, grid) {\n  grid.chars[0] = 7;\n  if (ctx.frame === 3) throw new Error("boom");\n}`,
    );
    await until(() => expect(session.errors.length).toBeGreaterThan(0));
    expect(session.errors[0]).toEqual({ message: "boom", line: 3 });
    await waitForFrames(session, 4);
    expect(session.stops).toEqual([]);
  });

  it("stops after 30 consecutive frame errors", async () => {
    const session = start(`export function frame() { throw new Error("always"); }`);
    await waitForStop(session, 8000);
    expect(session.errors).toHaveLength(30);
    expect(session.stops).toEqual([
      { kind: "too-many-errors", error: { message: "always", line: 1 } },
    ]);
    expect(session.frames).toEqual([]);
  }, 12_000);

  it("resets the error count after a good frame", async () => {
    const session = start(
      `export function frame(ctx) { if (ctx.frame % 2 === 0) throw new Error("odd one out"); }`,
    );
    await until(() => expect(session.errors.length).toBeGreaterThanOrEqual(35), {
      timeout: 8000,
    });
    expect(session.stops).toEqual([]);
  }, 12_000);

  it("fails the load on a syntax error", async () => {
    const session = start(`export function frame( {`);
    await waitForStop(session, 5000);
    expect(session.stops[0]?.kind).toBe("load-failed");
    expect(session.frames).toEqual([]);
  });

  it("fails the load on an exception in setup", async () => {
    const session = start(
      `export function setup() { throw new Error("no setup"); } export function frame() {}`,
    );
    await waitForStop(session, 5000);
    expect(session.stops).toEqual([
      { kind: "load-failed", error: { message: "no setup", line: 1 } },
    ]);
  });

  it("fails the load on invalid exports", async () => {
    const session = start(`export const nothing = 1;`);
    await waitForStop(session, 5000);
    expect(session.stops[0]?.kind).toBe("load-failed");
  });

  it("turns an uncaught error after loading into a warning", async () => {
    const session = start(
      `export function setup() { setTimeout(() => { throw new Error("late"); }, 100); } export function frame() {}`,
    );
    await until(() => expect(session.warnings.join("\n")).toContain("late"));
    expect(session.stops).toEqual([]);
  });

  it("recovers from a wallpaper that detaches the grid buffers", async () => {
    const session = start(
      `export function frame(ctx, state, grid) { if (ctx.frame === 2) grid.chars.buffer.transfer(); }`,
    );
    await until(() => expect(session.errors.length).toBeGreaterThan(0));
    expect(session.errors[0]?.message).toContain("detached");
    const framesBefore = session.frames.length;
    await waitForFrames(session, framesBefore + 3);
    expect(session.stops).toEqual([]);
  });

  it("sends no frames and schedules no animation frame while paused", async () => {
    const session = start(TIME_IN_FIRST_CELL);
    pauseAtFrame(session, 5);
    await until(() => expect(session.frames.length).toBe(5));
    const schedule = vi.spyOn(window, "requestAnimationFrame");
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(session.frames).toHaveLength(5);
    expect(schedule).not.toHaveBeenCalled();
  });

  it("does not jump the wallpaper time after a pause", async () => {
    const session = start(TIME_IN_FIRST_CELL);
    pauseAtFrame(session, 5);
    await until(() => expect(session.frames.length).toBe(5));
    await new Promise((resolve) => setTimeout(resolve, 500));
    session.host.resume();
    await waitForFrames(session, 7);
    const before = session.frames[4]?.first ?? 0;
    const after = session.frames[5]?.first ?? 0;
    expect(after - before).toBeLessThan(150);
  });

  it("resizes the wallpaper and delivers the next frame at the new size", async () => {
    const session = start(
      `let resizes = 0;
       export function resize() { resizes++; }
       export function frame(ctx, state, grid) { grid.chars[0] = ctx.cols; grid.chars[1] = resizes; }`,
    );
    await waitForFrames(session, 2);
    const frontBefore = session.buffers.at(-1);
    session.host.resize({ cols: 6, rows: 5, aspect: 0.5 });
    expect(frontBefore?.chars.length).toBe(12);
    expect(frontBefore?.cols).toBe(4);
    await until(() => expect(session.frames.at(-1)?.cols).toBe(6), { timeout: 5000 });
    const resized = session.frames.at(-1);
    expect(resized).toMatchObject({ cols: 6, rows: 5, first: 6, second: 1 });
  });

  it("applies a plain parameter live and restarts for a restart parameter", async () => {
    const session = start(
      `let setups = 0;
       export function setup() { setups++; }
       export function frame(ctx, state, grid) {
         grid.chars[0] = setups;
         grid.chars[1] = Math.round(ctx.params.speed * 10);
       }`,
    );
    await waitForFrames(session, 2);
    expect(session.frames.at(-1)).toMatchObject({ first: 1, second: 10 });
    session.host.setParams({ speed: 2 });
    await until(() => expect(session.frames.at(-1)).toMatchObject({ first: 1, second: 20 }));
    session.host.setParams({ speed: 2, style: "heavy" });
    await until(() => expect(session.frames.at(-1)).toMatchObject({ first: 2, second: 20 }));
    await waitForFrames(session, session.frames.length + 3);
    expect(session.frames.at(-1)).toMatchObject({ first: 2 });
  });

  it("emits nothing after dispose", async () => {
    const session = start(TIME_IN_FIRST_CELL);
    await waitForFrames(session, 3);
    session.host.dispose();
    const counts = [session.frames.length, session.errors.length, session.warnings.length];
    session.host.pause();
    session.host.resume();
    session.host.resize({ cols: 8, rows: 8, aspect: 1 });
    session.host.setParams({ speed: 3 });
    session.host.dispose();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect([session.frames.length, session.errors.length, session.warnings.length]).toEqual(counts);
    expect(session.stops).toEqual([]);
  });

  it("does not report a stop for a wallpaper disposed while stuck", async () => {
    const session = start(
      `export function frame() { reportError(new Error("entering the loop")); while (true) {} }`,
    );
    await until(() => expect(session.warnings.join("\n")).toContain("entering the loop"));
    session.host.dispose();
    await new Promise((resolve) => setTimeout(resolve, 2500));
    expect(session.stops).toEqual([]);
  }, 10_000);

  it("stops a flood of reported errors while the page keeps up", async () => {
    const session = start(
      `export function frame() { while (true) reportError(new Error("x")); }`,
      {},
      busyWarning,
    );
    await waitForStop(session, 5000);
    expect(session.stops).toEqual([{ kind: "stuck", during: "frame" }]);
    expect(session.warnings.length).toBeLessThanOrEqual(20);
  }, 10_000);

  it("stops a flood of events whose listener throws", async () => {
    const session = start(
      `export function frame() {
        const target = new EventTarget();
        target.addEventListener("x", () => { throw new Error("listener"); });
        while (true) target.dispatchEvent(new Event("x"));
      }`,
      {},
      busyWarning,
    );
    await waitForStop(session, 5000);
    expect(session.stops).toEqual([{ kind: "stuck", during: "frame" }]);
  }, 10_000);

  it("ignores forged frame requests and stops the loop that sends them", async () => {
    const session = start(
      `export function frame(ctx) {
        if (ctx.frame > 0) return;
        for (let id = 0; ; id++) {
          const until = performance.now() + 100;
          while (performance.now() < until) {}
          const cells = () => new Uint32Array(12);
          const buffers = { cols: 4, rows: 3, chars: cells(), fg: cells(), bg: cells() };
          const data = { type: "frame", id, elapsed: 0.1, aspect: 0.5, params: {}, restart: false, buffers };
          self.dispatchEvent(new MessageEvent("message", { data }));
        }
      }`,
    );
    await waitForStop(session, 5000);
    expect(session.stops).toEqual([{ kind: "stuck", during: "frame" }]);
    expect(session.frames).toEqual([]);
  }, 10_000);

  it("reports at most 20 unhandled rejections", async () => {
    const session = start(
      `export function setup() {
        for (let i = 0; i < 500; i++) Promise.reject(new Error("rejected"));
      }
      export function frame() {}`,
    );
    await until(() => expect(session.warnings).toHaveLength(20));
    expect(session.warnings[0]).toBe("rejected");
    await waitForFrames(session, 3);
    expect(session.warnings).toHaveLength(20);
    expect(session.stops).toEqual([]);
  });

  it("gives the wallpaper a console that cannot reach the native one", async () => {
    const session = start(
      `export function main() {
        console.log("from a wallpaper test");
        throw new Error(String(console.log) + typeof console.context?.());
      }`,
    );
    await until(() => expect(session.errors.length).toBeGreaterThan(0));
    expect(session.errors[0]?.message).not.toContain("[native code]");
    expect(session.errors[0]?.message).toContain("undefined");
  });

  it("accepts a shape with extra layout fields", async () => {
    const layout = { ...SHAPE, cellWidth: 10, cellHeight: 20, fontSize: 16 };
    const session = start(TIME_IN_FIRST_CELL, {}, undefined, layout);
    await waitForFrames(session, 2);
    expect(session.stops).toEqual([]);
  });

  it("turns an error reported in setup into a warning and keeps running", async () => {
    const session = start(
      `export function setup() { reportError(new Error("from setup")); } export function frame() {}`,
    );
    await until(() => expect(session.warnings.join("\n")).toContain("from setup"));
    await waitForFrames(session, 3);
    expect(session.stops).toEqual([]);
  });
});
