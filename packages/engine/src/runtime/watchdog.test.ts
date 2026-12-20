import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createWatchdog } from "./watchdog";

describe("createWatchdog", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("reports a frame that passes 2 seconds", () => {
    const onStuck = vi.fn();
    createWatchdog(onStuck).arm("frame");
    vi.advanceTimersByTime(1999);
    expect(onStuck).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onStuck).toHaveBeenCalledExactlyOnceWith("frame");
  });

  it("gives the load 10 seconds", () => {
    const onStuck = vi.fn();
    createWatchdog(onStuck).arm("load");
    vi.advanceTimersByTime(9999);
    expect(onStuck).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onStuck).toHaveBeenCalledExactlyOnceWith("load");
  });

  it("stays quiet once disarmed", () => {
    const onStuck = vi.fn();
    const watchdog = createWatchdog(onStuck);
    watchdog.arm("frame");
    watchdog.disarm();
    vi.advanceTimersByTime(60_000);
    expect(onStuck).not.toHaveBeenCalled();
  });

  it("restarts the deadline when armed again", () => {
    const onStuck = vi.fn();
    const watchdog = createWatchdog(onStuck);
    watchdog.arm("frame");
    vi.advanceTimersByTime(1500);
    watchdog.arm("frame");
    vi.advanceTimersByTime(1500);
    expect(onStuck).not.toHaveBeenCalled();
    vi.advanceTimersByTime(500);
    expect(onStuck).toHaveBeenCalledOnce();
  });

  it("blames the page, not the wallpaper, when the timer fires far too late", () => {
    const onStuck = vi.fn();
    let now = 0;
    createWatchdog(onStuck, () => now).arm("frame");
    now = 60_000;
    vi.advanceTimersByTime(2000);
    expect(onStuck).not.toHaveBeenCalled();
    now = 62_000;
    vi.advanceTimersByTime(2000);
    expect(onStuck).toHaveBeenCalledExactlyOnceWith("frame");
  });

  it("rearms for a late timer only once per request", () => {
    const onStuck = vi.fn();
    let now = 0;
    createWatchdog(onStuck, () => now).arm("frame");
    now = 60_000;
    vi.advanceTimersByTime(2000);
    expect(onStuck).not.toHaveBeenCalled();
    now = 120_000;
    vi.advanceTimersByTime(2000);
    expect(onStuck).toHaveBeenCalledExactlyOnceWith("frame");
  });

  it("gives a new request a fresh rearm", () => {
    const onStuck = vi.fn();
    let now = 0;
    const watchdog = createWatchdog(onStuck, () => now);
    watchdog.arm("frame");
    now = 60_000;
    vi.advanceTimersByTime(2000);
    watchdog.arm("frame");
    now = 120_000;
    vi.advanceTimersByTime(2000);
    expect(onStuck).not.toHaveBeenCalled();
  });

  it("accepts a timer that fires a little late", () => {
    const onStuck = vi.fn();
    let now = 0;
    createWatchdog(onStuck, () => now).arm("frame");
    now = 2400;
    vi.advanceTimersByTime(2000);
    expect(onStuck).toHaveBeenCalledOnce();
  });
});
