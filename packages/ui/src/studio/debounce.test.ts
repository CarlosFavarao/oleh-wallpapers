import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createDebouncer } from "./debounce";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test("fires once with the last value after the delay", () => {
  const fire = vi.fn();
  const debouncer = createDebouncer<string>(400, fire);
  debouncer.schedule("a");
  vi.advanceTimersByTime(300);
  debouncer.schedule("b");
  vi.advanceTimersByTime(399);
  expect(fire).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(fire).toHaveBeenCalledExactlyOnceWith("b");
});

test("flush fires the pending value immediately and only once", () => {
  const fire = vi.fn();
  const debouncer = createDebouncer<string>(400, fire);
  debouncer.schedule("a");
  debouncer.flush();
  vi.advanceTimersByTime(1000);
  expect(fire).toHaveBeenCalledExactlyOnceWith("a");
});

test("cancel drops the pending value", () => {
  const fire = vi.fn();
  const debouncer = createDebouncer<string>(400, fire);
  debouncer.schedule("a");
  debouncer.cancel();
  vi.advanceTimersByTime(1000);
  debouncer.flush();
  expect(fire).not.toHaveBeenCalled();
});
