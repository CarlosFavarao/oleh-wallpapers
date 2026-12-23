import { describe, expect, it } from "vitest";
import { activeGuideAtFirstLine, indentation } from "./indent-guides";

describe("indentation", () => {
  it("guesses two spaces and draws a guide per level", () => {
    const lines = ["function a() {", "  if (b) {", "    c();", "  }", "}"];
    expect(indentation(lines)).toEqual({ tabSize: 2, guides: [0, 1, 2, 1, 0] });
  });

  it("guesses four spaces", () => {
    const lines = ["function a() {", "    if (b) {", "        c();", "    }", "}"];
    expect(indentation(lines)).toEqual({ tabSize: 4, guides: [0, 1, 2, 1, 0] });
  });

  it("continues the guides of the block around a blank line", () => {
    const lines = ["{", "  a;", "", "  b;", "}", ""];
    expect(indentation(lines).guides).toEqual([0, 1, 1, 1, 0, 0]);
  });

  it("gives a blank line at the end of a block the level inside it", () => {
    const lines = ["{", "  {", "    a;", "", "  }", "}"];
    expect(indentation(lines).guides).toEqual([0, 1, 2, 2, 1, 0]);
  });
});

describe("activeGuideAtFirstLine", () => {
  it("lights the scope that the first line opens", () => {
    expect(activeGuideAtFirstLine([0, 1, 2, 1, 0])).toEqual({ level: 1, fromRow: 1, toRow: 3 });
  });

  it("lights nothing when the first line opens no scope", () => {
    expect(activeGuideAtFirstLine([0, 0, 1, 0])).toBeNull();
  });
});
