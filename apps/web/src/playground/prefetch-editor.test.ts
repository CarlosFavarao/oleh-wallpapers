import { expect, test, vi } from "vitest";
import { prefetchAfterFirstFrame } from "./prefetch-editor";
import { createStatusStore } from "./status-store";

const grid = { cols: 10, rows: 5, fps: 30 };

test("prefetches the editor once, after the preview first runs", () => {
  const store = createStatusStore();
  const prefetch = vi.fn();
  prefetchAfterFirstFrame(store, prefetch);

  store.set({ state: "loading", ...grid });
  expect(prefetch).not.toHaveBeenCalled();

  store.set({ state: "running", ...grid });
  store.set({ state: "paused", ...grid });
  store.set({ state: "running", ...grid });
  expect(prefetch).toHaveBeenCalledTimes(1);
});

test("does nothing once unsubscribed", () => {
  const store = createStatusStore();
  const prefetch = vi.fn();
  prefetchAfterFirstFrame(store, prefetch)();
  store.set({ state: "running", ...grid });
  expect(prefetch).not.toHaveBeenCalled();
});
