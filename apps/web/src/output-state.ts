import type { RuntimeError, StopReason } from "@oleh-wallpapers/engine";

const MAX_NOTES = 8;

export type OutputState = {
  grid: { cols: number; rows: number } | null;
  frames: number;
  notes: string[];
  stopped: string | null;
};

export type OutputAction =
  | { type: "reset" }
  | { type: "grid"; cols: number; rows: number }
  | { type: "frame" }
  | { type: "error"; error: RuntimeError }
  | { type: "warning"; message: string }
  | { type: "stopped"; reason: StopReason }
  | { type: "failed"; message: string };

export const INITIAL_OUTPUT: OutputState = { grid: null, frames: 0, notes: [], stopped: null };

function describeError({ message, line }: RuntimeError): string {
  return line === null ? message : `${message} (line ${line})`;
}

export function describeStop(reason: StopReason): string {
  switch (reason.kind) {
    case "load-failed":
      return `load-failed: ${describeError(reason.error)}`;
    case "too-many-errors":
      return `too-many-errors: ${describeError(reason.error)}`;
    case "stuck":
      return `stuck: no response during ${reason.during}`;
    case "protocol-violation":
      return "protocol-violation";
  }
}

function withNote(state: OutputState, note: string): OutputState {
  return { ...state, notes: [...state.notes, note].slice(-MAX_NOTES) };
}

export function outputReducer(state: OutputState, action: OutputAction): OutputState {
  switch (action.type) {
    case "reset":
      return INITIAL_OUTPUT;
    case "grid":
      return { ...state, grid: { cols: action.cols, rows: action.rows } };
    case "frame":
      return { ...state, frames: state.frames + 1 };
    case "error":
      return withNote(state, `error: ${describeError(action.error)}`);
    case "warning":
      return withNote(state, `warning: ${action.message}`);
    case "stopped":
      return { ...state, stopped: describeStop(action.reason) };
    case "failed":
      return { ...state, stopped: action.message };
  }
}
