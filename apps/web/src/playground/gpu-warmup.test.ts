import { afterEach, beforeEach, expect, test, vi } from "vitest";

type Outcome = "message" | "error" | "throw";

const created: FakeWorker[] = [];

class FakeWorker extends EventTarget {
  static outcome: Outcome = "message";
  terminated = false;

  constructor(readonly url: string) {
    super();
    if (FakeWorker.outcome === "throw") throw new Error("blocked");
    created.push(this);
  }

  terminate() {
    this.terminated = true;
  }

  settle() {
    this.dispatchEvent(new Event(FakeWorker.outcome));
  }
}

const revokeObjectURL = vi.fn();

async function freshModule() {
  vi.resetModules();
  return import("./gpu-warmup");
}

beforeEach(() => {
  created.length = 0;
  FakeWorker.outcome = "message";
  vi.stubGlobal("Worker", FakeWorker);
  vi.stubGlobal("OffscreenCanvas", class {});
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:probe");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(revokeObjectURL);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  revokeObjectURL.mockClear();
});

test("stays cold until the probe worker answers, then frees the worker", async () => {
  const { isGpuWarm, warmUpGpu } = await freshModule();
  const warming = warmUpGpu();
  await Promise.resolve();
  expect(isGpuWarm()).toBe(false);
  expect(created).toHaveLength(1);

  created[0]?.settle();
  await warming;

  expect(isGpuWarm()).toBe(true);
  expect(created[0]?.terminated).toBe(true);
  expect(revokeObjectURL).toHaveBeenCalledWith("blob:probe");
});

test("starts one probe however many times it is asked", async () => {
  const { warmUpGpu } = await freshModule();
  const first = warmUpGpu();
  const second = warmUpGpu();
  expect(second).toBe(first);
  expect(created).toHaveLength(1);
});

test("gives up on a probe that never answers", async () => {
  vi.useFakeTimers();
  const { isGpuWarm, warmUpGpu, PROBE_TIMEOUT_MS } = await freshModule();
  const warming = warmUpGpu();
  await vi.advanceTimersByTimeAsync(PROBE_TIMEOUT_MS - 1);
  expect(isGpuWarm()).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  await warming;
  expect(isGpuWarm()).toBe(true);
  expect(created[0]?.terminated).toBe(true);
});

test("counts a failed probe as warm so the preview still mounts", async () => {
  FakeWorker.outcome = "error";
  const { isGpuWarm, warmUpGpu } = await freshModule();
  const warming = warmUpGpu();
  created[0]?.settle();
  await warming;
  expect(isGpuWarm()).toBe(true);
  expect(created[0]?.terminated).toBe(true);
});

test("counts a worker that cannot start as warm", async () => {
  FakeWorker.outcome = "throw";
  const { isGpuWarm, warmUpGpu } = await freshModule();
  await warmUpGpu();
  expect(isGpuWarm()).toBe(true);
  expect(revokeObjectURL).toHaveBeenCalledWith("blob:probe");
});

test("is warm at once where workers cannot hold a canvas", async () => {
  vi.stubGlobal("OffscreenCanvas", undefined);
  const { isGpuWarm, warmUpGpu } = await freshModule();
  await warmUpGpu();
  expect(isGpuWarm()).toBe(true);
  expect(created).toHaveLength(0);
});
