import type { RuntimeError, StopReason } from "@oleh-wallpapers/engine";

export type PreviewProblem =
  | { kind: "frame-error"; error: RuntimeError }
  | { kind: "stopped"; reason: StopReason }
  | { kind: "renderer-failed"; message: string };

export type PreviewOutput = {
  drawn: boolean;
  problem: PreviewProblem | null;
};

export type PreviewAction =
  | { type: "reset" }
  | { type: "frame" }
  | { type: "error"; error: RuntimeError }
  | { type: "stopped"; reason: StopReason }
  | { type: "renderer-failed"; message: string };

export type ProblemView = {
  title: string;
  message: string;
  line: number | null;
};

export const INITIAL_OUTPUT: PreviewOutput = { drawn: false, problem: null };

export function previewReducer(state: PreviewOutput, action: PreviewAction): PreviewOutput {
  switch (action.type) {
    case "reset":
      return INITIAL_OUTPUT;
    case "frame":
      if (state.problem?.kind === "stopped" || state.problem?.kind === "renderer-failed") {
        return state;
      }
      if (state.drawn && state.problem === null) return state;
      return { drawn: true, problem: null };
    case "error":
      if (state.problem?.kind === "stopped") return state;
      if (
        state.problem?.kind === "frame-error" &&
        state.problem.error.message === action.error.message &&
        state.problem.error.line === action.error.line
      ) {
        return state;
      }
      return { ...state, problem: { kind: "frame-error", error: action.error } };
    case "stopped":
      return { ...state, problem: { kind: "stopped", reason: action.reason } };
    case "renderer-failed":
      return { drawn: false, problem: { kind: "renderer-failed", message: action.message } };
  }
}

function withHint(message: string, hint: string): string {
  const sentence = /[.!?]$/.test(message) ? message : `${message}.`;
  return `${sentence} ${hint}`;
}

export function describeProblem(problem: PreviewProblem): ProblemView {
  switch (problem.kind) {
    case "frame-error":
      return { title: "Error", ...problem.error };
    case "renderer-failed":
      return {
        title: "Can't draw",
        message: withHint(problem.message, "Try another browser or update your graphics driver."),
        line: null,
      };
    case "stopped":
      return describeStop(problem.reason);
  }
}

function describeStop(reason: StopReason): ProblemView {
  switch (reason.kind) {
    case "load-failed":
      return { title: "Failed to load", ...reason.error };
    case "too-many-errors":
      return {
        title: "Stopped after too many errors",
        message: withHint(reason.error.message, "Fix the error to start it again."),
        line: reason.error.line,
      };
    case "stuck":
      return {
        title: "Wallpaper stopped",
        message:
          "The wallpaper took too long and was stopped. Look for an infinite loop in main or setup.",
        line: null,
      };
    case "protocol-violation":
      return {
        title: "Wallpaper stopped",
        message:
          "The wallpaper broke the runtime and was stopped. Edit the code to start it again.",
        line: null,
      };
  }
}
