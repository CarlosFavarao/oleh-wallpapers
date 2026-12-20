export type WatchdogPhase = "load" | "frame";

export const DEADLINES_MS: Record<WatchdogPhase, number> = { load: 10_000, frame: 2_000 };

const PAGE_STALL_MS = 500;
const MAX_REARMS = 1;

export type Watchdog = {
  arm(phase: WatchdogPhase): void;
  disarm(): void;
};

type Armed = { timer: ReturnType<typeof setTimeout> };

export function createWatchdog(
  onStuck: (phase: WatchdogPhase) => void,
  now: () => number = () => performance.now(),
): Watchdog {
  let armed: Armed | null = null;

  function start(phase: WatchdogPhase, rearms: number) {
    const startedAt = now();
    const timer = setTimeout(() => fire(phase, startedAt, rearms), DEADLINES_MS[phase]);
    armed = { timer };
  }

  function fire(phase: WatchdogPhase, startedAt: number, rearms: number) {
    const lateBy = now() - startedAt - DEADLINES_MS[phase];
    if (lateBy > PAGE_STALL_MS && rearms < MAX_REARMS) {
      start(phase, rearms + 1);
      return;
    }
    armed = null;
    onStuck(phase);
  }

  function disarm() {
    if (armed === null) return;
    clearTimeout(armed.timer);
    armed = null;
  }

  return {
    arm(phase) {
      disarm();
      start(phase, 0);
    },
    disarm,
  };
}
