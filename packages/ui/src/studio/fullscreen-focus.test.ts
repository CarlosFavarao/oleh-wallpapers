import { expect, it } from "vitest";
import { leftFullscreen } from "./fullscreen-focus";

it("does not move focus on mount or while staying inline", () => {
  expect(leftFullscreen("inline", "inline")).toBe(false);
});

it("returns focus when leaving either fullscreen mode", () => {
  expect(leftFullscreen("native", "inline")).toBe(true);
  expect(leftFullscreen("window", "inline")).toBe(true);
});

it("does not return focus when entering or switching between fullscreen modes", () => {
  expect(leftFullscreen("inline", "native")).toBe(false);
  expect(leftFullscreen("native", "window")).toBe(false);
});
