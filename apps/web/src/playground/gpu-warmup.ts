import { useSyncExternalStore } from "react";

const PROBE_SOURCE = 'new OffscreenCanvas(1, 1).getContext("webgl2"); postMessage(null);';
export const PROBE_TIMEOUT_MS = 1500;

let warming: Promise<void> | null = null;
let warm = false;
const listeners = new Set<() => void>();

export function isGpuWarm(): boolean {
  return warm;
}

export function warmUpGpu(): Promise<void> {
  warming ??= probe().then(() => {
    warm = true;
    for (const listener of listeners) listener();
  });
  return warming;
}

export function useGpuWarm(): boolean {
  return useSyncExternalStore(subscribe, isGpuWarm);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  void warmUpGpu();
  return () => listeners.delete(listener);
}

function probe(): Promise<void> {
  if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") {
    return Promise.resolve();
  }
  const url = URL.createObjectURL(new Blob([PROBE_SOURCE], { type: "text/javascript" }));
  return new Promise<void>((resolve) => {
    const worker = new Worker(url);
    const finish = () => {
      clearTimeout(timer);
      worker.terminate();
      resolve();
    };
    const timer = setTimeout(finish, PROBE_TIMEOUT_MS);
    worker.addEventListener("message", finish);
    worker.addEventListener("error", finish);
  })
    .catch(() => {})
    .finally(() => URL.revokeObjectURL(url));
}
