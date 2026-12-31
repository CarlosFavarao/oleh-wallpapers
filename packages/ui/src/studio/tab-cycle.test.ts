import { expect, it } from "vitest";
import { wrapTarget } from "./tab-cycle";

it("leaves the browser alone in the middle of the list", () => {
  expect(wrapTarget(["a", "b", "c"], "b", false)).toBeNull();
  expect(wrapTarget(["a", "b", "c"], "b", true)).toBeNull();
});

it("wraps from the last item to the first and back", () => {
  expect(wrapTarget(["a", "b", "c"], "c", false)).toBe("a");
  expect(wrapTarget(["a", "b", "c"], "a", true)).toBe("c");
});

it("enters the cycle from outside it", () => {
  expect(wrapTarget(["a", "b"], "stage", false)).toBe("a");
  expect(wrapTarget(["a", "b"], "stage", true)).toBe("b");
});

it("has nothing to wrap to without items", () => {
  expect(wrapTarget([], "stage", false)).toBeNull();
});
