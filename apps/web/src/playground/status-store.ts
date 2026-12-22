import type { PreviewStatus } from "@oleh-wallpapers/ui";
import { useSyncExternalStore } from "react";

export type StatusStore = {
  get: () => PreviewStatus | null;
  set: (status: PreviewStatus) => void;
  subscribe: (listener: () => void) => () => void;
};

function sameStatus(a: PreviewStatus | null, b: PreviewStatus): boolean {
  return a?.state === b.state && a.cols === b.cols && a.rows === b.rows && a.fps === b.fps;
}

export function createStatusStore(): StatusStore {
  let current: PreviewStatus | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set(next) {
      if (sameStatus(current, next)) return;
      current = next;
      for (const listener of listeners) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export function useStatus(store: StatusStore): PreviewStatus | null {
  return useSyncExternalStore(store.subscribe, store.get);
}
