import { describe, expect, it } from "vitest";
import { createFrameClock } from "./frame-clock";

function simulate(fps: number, hz: number, seconds: number) {
  const clock = createFrameClock(fps);
  const vsync = 1000 / hz;
  const frames: { at: number; elapsed: number }[] = [];
  for (let index = 1; index * vsync <= seconds * 1000; index++) {
    const jitter = ((index * 7) % 5) * 0.2 - 0.4;
    const at = index * vsync + jitter;
    const elapsed = clock.tick(at);
    if (elapsed !== null) frames.push({ at, elapsed });
  }
  return frames;
}

describe("createFrameClock", () => {
  it.each([
    [60, 60],
    [60, 75],
    [60, 144],
    [30, 60],
    [30, 75],
    [30, 144],
    [24, 60],
    [1, 60],
  ])("averages %i fps on a %i Hz display", (fps, hz) => {
    const frames = simulate(fps, hz, 20);
    expect(frames.length / 20).toBeCloseTo(fps, 0);
  });

  it("reports the first frame with no elapsed time", () => {
    const clock = createFrameClock(30);
    expect(clock.tick(1000)).toBe(0);
  });

  it("reports the seconds since the previous frame", () => {
    const clock = createFrameClock(30);
    clock.tick(1000);
    expect(clock.tick(1034)).toBeCloseTo(0.034, 5);
  });

  it("skips ticks that arrive well before the next frame is due", () => {
    const clock = createFrameClock(30);
    clock.tick(0);
    expect(clock.tick(10)).toBeNull();
    expect(clock.tick(20)).toBeNull();
    expect(clock.tick(33)).not.toBeNull();
  });

  it("does not try to recover frames after a long stall", () => {
    const clock = createFrameClock(30);
    clock.tick(0);
    expect(clock.tick(5000)).toBeCloseTo(5, 5);
    expect(clock.tick(5010)).toBeNull();
    expect(clock.tick(5034)).not.toBeNull();
  });

  it("does not count paused time", () => {
    const clock = createFrameClock(30);
    clock.tick(0);
    clock.tick(33);
    clock.pause(40);
    expect(clock.tick(500)).toBeNull();
    clock.resume(10_040);
    expect(clock.tick(10_040)).toBeNull();
    expect(clock.tick(10_066)).toBeCloseTo(0.033, 2);
  });

  it("ignores pause and resume that do not apply", () => {
    const clock = createFrameClock(30);
    clock.pause(0);
    clock.resume(10);
    expect(clock.tick(20)).toBe(0);
    clock.resume(30);
    expect(clock.tick(60)).not.toBeNull();
  });
});
