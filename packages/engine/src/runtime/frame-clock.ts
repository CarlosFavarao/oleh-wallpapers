const EARLY_TOLERANCE_MS = 2;

export type FrameClock = {
  tick(now: number): number | null;
  pause(now: number): void;
  resume(now: number): void;
};

type ClockState =
  | { kind: "fresh" }
  | { kind: "running"; lastFrameAt: number; nextDueAt: number }
  | { kind: "paused"; lastFrameAt: number; nextDueAt: number; pausedAt: number };

export function createFrameClock(fps: number): FrameClock {
  const interval = 1000 / fps;
  let state: ClockState = { kind: "fresh" };

  return {
    tick(now) {
      if (state.kind === "paused") return null;
      if (state.kind === "fresh") {
        state = { kind: "running", lastFrameAt: now, nextDueAt: now + interval };
        return 0;
      }
      if (now < state.nextDueAt - EARLY_TOLERANCE_MS) return null;
      const elapsed = Math.max(0, now - state.lastFrameAt) / 1000;
      const lateBy = now - state.nextDueAt;
      const nextDueAt = lateBy >= interval ? now + interval : state.nextDueAt + interval;
      state = { kind: "running", lastFrameAt: now, nextDueAt };
      return elapsed;
    },
    pause(now) {
      if (state.kind !== "running") return;
      state = { ...state, kind: "paused", pausedAt: now };
    },
    resume(now) {
      if (state.kind !== "paused") return;
      const pausedFor = Math.max(0, now - state.pausedAt);
      state = {
        kind: "running",
        lastFrameAt: state.lastFrameAt + pausedFor,
        nextDueAt: state.nextDueAt + pausedFor,
      };
    },
  };
}
