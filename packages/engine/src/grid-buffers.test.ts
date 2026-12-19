import { describe, expect, it } from "vitest";
import { createGridBuffers } from "./grid-buffers";

describe("createGridBuffers", () => {
  it("allocates zeroed buffers of cols * rows", () => {
    const grid = createGridBuffers({ cols: 4, rows: 3 });
    expect(grid.cols).toBe(4);
    expect(grid.rows).toBe(3);
    for (const buffer of [grid.chars, grid.fg, grid.bg]) {
      expect(buffer).toBeInstanceOf(Uint32Array);
      expect(buffer.length).toBe(12);
      expect(buffer.every((value) => value === 0)).toBe(true);
    }
  });

  it("gives each buffer its own memory", () => {
    const grid = createGridBuffers({ cols: 2, rows: 2 });
    grid.chars[0] = 65;
    expect(grid.fg[0]).toBe(0);
    expect(grid.bg[0]).toBe(0);
  });

  it("allows an empty grid", () => {
    expect(createGridBuffers({ cols: 0, rows: 0 }).chars.length).toBe(0);
  });
});
