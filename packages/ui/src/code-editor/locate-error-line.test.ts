import { describe, expect, it } from "vitest";
import { lineOfError, lineOfPath } from "./locate-error-line";

const TEXT = `{
  "id": "plasma",
  "render": {
    "fps": 100,
    "label": "a \\"quoted\\" { value"
  },
  "params": {
    "speed": {
      "type": "number",
      "max": 3,
      "options": ["a", "b", "c"]
    }
  }
}`;

describe("lineOfPath", () => {
  it("finds a top-level key", () => {
    expect(lineOfPath(TEXT, "id")).toBe(2);
  });

  it("finds a nested key", () => {
    expect(lineOfPath(TEXT, "render.fps")).toBe(4);
    expect(lineOfPath(TEXT, "params.speed.max")).toBe(10);
  });

  it("is not fooled by braces and quotes inside strings", () => {
    expect(lineOfPath(TEXT, "params.speed")).toBe(8);
  });

  it("finds an array element", () => {
    expect(lineOfPath(TEXT, "params.speed.options.1")).toBe(11);
  });

  it("falls back to the closest key that exists", () => {
    expect(lineOfPath(TEXT, "params.speed.min")).toBe(8);
    expect(lineOfPath(TEXT, "missing")).toBe(1);
  });

  it("points the empty path at the first line of content", () => {
    expect(lineOfPath(`\n\n{"a":1}`, "")).toBe(3);
  });
});

describe("lineOfError", () => {
  it("locates a schema error by its path", () => {
    expect(lineOfError(TEXT, { path: "render.fps", message: "too big" })).toBe(4);
  });

  it("uses the line reported by a syntax error", () => {
    expect(lineOfError(TEXT, { path: "", message: "bad (line 7 column 2)" })).toBe(7);
  });

  it("uses the position reported by a syntax error", () => {
    expect(lineOfError("{\n\n  x", { path: "", message: "bad token at position 5" })).toBe(3);
  });

  it("has no line for a syntax error without a location", () => {
    expect(lineOfError(TEXT, { path: "", message: "bad" })).toBeNull();
  });
});
