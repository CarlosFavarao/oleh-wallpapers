import type { RuntimeError } from "@oleh-wallpapers/engine";
import { expect, test } from "vitest";
import {
  describeProblem,
  INITIAL_OUTPUT,
  type PreviewOutput,
  previewReducer,
} from "./preview-state";

const ERROR: RuntimeError = { message: "boom", line: 3 };

const STOPPED: PreviewOutput = {
  drawn: true,
  problem: { kind: "stopped", reason: { kind: "stuck", during: "frame" } },
};

const RENDERER_FAILED: PreviewOutput = {
  drawn: false,
  problem: { kind: "renderer-failed", message: "WebGL2 is not available" },
};

test("a good frame clears a frame error", () => {
  const failing = previewReducer(INITIAL_OUTPUT, { type: "error", error: ERROR });
  expect(failing.problem?.kind).toBe("frame-error");
  expect(previewReducer(failing, { type: "frame" })).toEqual({ drawn: true, problem: null });
});

test("a good frame does not clear a stop or a renderer failure", () => {
  expect(previewReducer(STOPPED, { type: "frame" })).toBe(STOPPED);
  expect(previewReducer(RENDERER_FAILED, { type: "frame" })).toBe(RENDERER_FAILED);
});

test("an error after a stop is ignored", () => {
  expect(previewReducer(STOPPED, { type: "error", error: ERROR })).toBe(STOPPED);
});

test("the same frame error again keeps the same state", () => {
  const failing = previewReducer(INITIAL_OUTPUT, { type: "error", error: ERROR });
  expect(previewReducer(failing, { type: "error", error: { ...ERROR } })).toBe(failing);
  const moved = previewReducer(failing, { type: "error", error: { ...ERROR, line: 4 } });
  expect(moved).not.toBe(failing);
});

test("guidance goes in its own sentence without doubling the punctuation", () => {
  const stopped = (message: string) =>
    describeProblem({
      kind: "stopped",
      reason: { kind: "too-many-errors", error: { message, line: 2 } },
    });
  expect(stopped("Bad cell.").message).toBe("Bad cell. Fix the error to start it again.");
  expect(stopped("Bad cell").message).toBe("Bad cell. Fix the error to start it again.");
  expect(stopped("Bad cell?").message).not.toContain("?.");
  expect(describeProblem(RENDERER_FAILED.problem as never).message).not.toContain("..");
});

test("a stuck wallpaper explains what happened and what to do", () => {
  const view = describeProblem({ kind: "stopped", reason: { kind: "stuck", during: "load" } });
  expect(view.message).toContain("took too long");
  expect(view.message).toContain("infinite loop");
  expect(view.line).toBeNull();
});
