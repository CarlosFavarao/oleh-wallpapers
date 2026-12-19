import type { RuntimeError } from "./protocol";

const MAX_MESSAGE_LENGTH = 1000;
const UNKNOWN_MESSAGE = "Unknown error";
const POSITION = /^(\d+):\d+/;

function readMessage(thrown: unknown): string {
  try {
    const text =
      thrown instanceof Error
        ? thrown.name === "Error"
          ? `${thrown.message}`
          : `${thrown.name}: ${thrown.message}`
        : String(thrown);
    return text.slice(0, MAX_MESSAGE_LENGTH);
  } catch {
    return UNKNOWN_MESSAGE;
  }
}

function findLine(thrown: unknown, moduleUrl: string): number | null {
  try {
    if (!(thrown instanceof Error)) return null;
    const stack: unknown = thrown.stack;
    if (typeof stack !== "string") return null;
    const marker = `${moduleUrl}:`;
    for (const stackLine of stack.split("\n")) {
      const at = stackLine.indexOf(marker);
      if (at === -1) continue;
      const match = POSITION.exec(stackLine.slice(at + marker.length));
      if (match?.[1] === undefined) continue;
      const line = Number(match[1]);
      return Number.isSafeInteger(line) && line > 0 ? line : null;
    }
    return null;
  } catch {
    return null;
  }
}

export function describeError(thrown: unknown, moduleUrl: string): RuntimeError {
  return { message: readMessage(thrown), line: findLine(thrown, moduleUrl) };
}
