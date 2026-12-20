import { afterEach, describe, expect, it } from "vitest";
import { createGridBuffers, type GridBuffers, type GridSize } from "../grid-buffers";
import type { Manifest } from "../manifest/manifest";
import { GlyphRenderer, type ResizeInput } from "./glyph-renderer";

type Pixel = [number, number, number];

const render: Manifest["render"] = {
  fps: 30,
  fontSize: 16,
  background: "#000000",
  foreground: "#ffffff",
};

const created: GlyphRenderer[] = [];

afterEach(() => {
  for (const renderer of created.splice(0)) renderer.dispose();
});

function setup(size: Partial<ResizeInput> = {}) {
  const canvas = document.createElement("canvas");
  document.body.append(canvas);
  const renderer = new GlyphRenderer(canvas);
  created.push(renderer);
  const layout = renderer.resize({
    width: 103,
    height: 67,
    devicePixelRatio: 1,
    render: { ...render, cols: 23 },
    ...size,
  });
  return { canvas, renderer, layout };
}

function filled(
  layout: GridSize,
  cell: (index: number) => { char: string; fg?: number; bg?: number },
): GridBuffers {
  const buffers = createGridBuffers(layout);
  for (let index = 0; index < layout.cols * layout.rows; index++) {
    const { char, fg = 0xffffff, bg = 0 } = cell(index);
    buffers.chars[index] = char.codePointAt(0) ?? 0;
    buffers.fg[index] = fg;
    buffers.bg[index] = bg;
  }
  return buffers;
}

function readFrame(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2");
  if (!gl) throw new Error("no webgl2 context");
  const { width, height } = canvas;
  const data = new Uint8Array(width * height * 4);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);
  return {
    width,
    height,
    data,
    at(x: number, y: number): Pixel {
      const offset = ((height - 1 - y) * width + x) * 4;
      return [data[offset] ?? -1, data[offset + 1] ?? -1, data[offset + 2] ?? -1];
    },
  };
}

function expectUniform(frame: ReturnType<typeof readFrame>, color: Pixel) {
  const wrong: string[] = [];
  for (let y = 0; y < frame.height; y++) {
    for (let x = 0; x < frame.width; x++) {
      const pixel = frame.at(x, y);
      if (pixel.some((value, channel) => value !== color[channel])) {
        wrong.push(`${x},${y}=${pixel}`);
      }
    }
  }
  expect(wrong.slice(0, 5)).toEqual([]);
}

describe("GlyphRenderer", () => {
  it("fills every pixel of a fractional grid with fg for the full block", () => {
    const { canvas, renderer, layout } = setup();
    expect(layout.cellWidth).not.toBe(Math.floor(layout.cellWidth));
    renderer.draw(filled(layout, () => ({ char: "█", fg: 0xff8040, bg: 0x102030 })));
    expectUniform(readFrame(canvas), [0xff, 0x80, 0x40]);
  });

  it("fills every pixel with bg for a space", () => {
    const { canvas, renderer, layout } = setup();
    renderer.draw(filled(layout, () => ({ char: " ", fg: 0xff8040, bg: 0x102030 })));
    expectUniform(readFrame(canvas), [0x10, 0x20, 0x30]);
  });

  it("keeps red, green and blue in order", () => {
    const { canvas, renderer, layout } = setup();
    renderer.draw(filled(layout, () => ({ char: "█", fg: 0x112233 })));
    expect(readFrame(canvas).at(0, 0)).toEqual([0x11, 0x22, 0x33]);
  });

  it("paints each corner of the grid from its own cell", () => {
    const { canvas, renderer, layout } = setup();
    const corners = [
      0,
      layout.cols - 1,
      (layout.rows - 1) * layout.cols,
      layout.cols * layout.rows - 1,
    ];
    const colors = [0xff0000, 0x00ff00, 0x0000ff, 0xffff00];
    renderer.draw(
      filled(layout, (index) => {
        const corner = corners.indexOf(index);
        return corner < 0 ? { char: " " } : { char: "█", fg: colors[corner] ?? 0 };
      }),
    );
    const frame = readFrame(canvas);
    const last = [frame.width - 1, frame.height - 1] as const;
    expect(frame.at(0, 0)).toEqual([255, 0, 0]);
    expect(frame.at(last[0], 0)).toEqual([0, 255, 0]);
    expect(frame.at(0, last[1])).toEqual([0, 0, 255]);
    expect(frame.at(last[0], last[1])).toEqual([255, 255, 0]);
    expect(frame.at(Math.floor(frame.width / 2), Math.floor(frame.height / 2))).toEqual([0, 0, 0]);
  });

  it("draws an unsupported character the same as a question mark", () => {
    const { canvas, renderer, layout } = setup();
    renderer.draw(filled(layout, () => ({ char: "?" })));
    const question = readFrame(canvas).data.slice();
    renderer.draw(filled(layout, () => ({ char: "漢" })));
    const han = readFrame(canvas).data;
    expect(question.some((value) => value > 0)).toBe(true);
    expect(han).toEqual(question);
  });

  it("keeps old glyphs correct after the atlas grows", () => {
    const { canvas, renderer, layout } = setup({
      width: 400,
      height: 300,
      render: { ...render, cols: 40 },
    });
    const sample = filled(layout, (index) => ({ char: "AB#@%&█│⣿".charAt(index % 9) }));
    renderer.draw(sample);
    const before = readFrame(canvas).data.slice();

    const distinct = layout.cols * layout.rows;
    expect(distinct).toBeGreaterThan(256);
    renderer.draw(filled(layout, (index) => ({ char: String.fromCodePoint(0x100 + index) })));
    renderer.draw(sample);
    expect(readFrame(canvas).data).toEqual(before);
  });

  it("stretches buffers of a different size over the canvas", () => {
    const { canvas, renderer } = setup();
    const colors = [0xff0000, 0x00ff00, 0x0000ff, 0xffff00, 0x00ffff, 0xff00ff];
    const grid = { cols: 3, rows: 2 };
    renderer.draw(filled(grid, (index) => ({ char: "█", fg: colors[index] ?? 0 })));
    const frame = readFrame(canvas);
    colors.forEach((color, index) => {
      const x = Math.ceil(((index % grid.cols) * frame.width) / grid.cols);
      const y = Math.ceil((Math.floor(index / grid.cols) * frame.height) / grid.rows);
      expect(frame.at(x, y)).toEqual([color >> 16, (color >> 8) & 0xff, color & 0xff]);
    });
  });

  it("keeps buffers drawn before the first resize", () => {
    const canvas = document.createElement("canvas");
    const renderer = new GlyphRenderer(canvas);
    created.push(renderer);
    renderer.draw(filled({ cols: 2, rows: 2 }, () => ({ char: "█", fg: 0x336699 })));
    renderer.resize({
      width: 103,
      height: 67,
      devicePixelRatio: 1,
      render: { ...render, cols: 23 },
    });
    expect(readFrame(canvas).at(0, 0)).toEqual([0x33, 0x66, 0x99]);
  });

  it("keeps the image when resize is not followed by a draw", () => {
    const { canvas, renderer, layout } = setup();
    renderer.draw(filled(layout, () => ({ char: "█", fg: 0x336699 })));
    renderer.resize({
      width: 120,
      height: 80,
      devicePixelRatio: 1,
      render: { ...render, cols: 30 },
    });
    expect(canvas.width).toBe(120);
    expect(readFrame(canvas).at(0, 0)).toEqual([0x33, 0x66, 0x99]);
  });

  it("rounds the physical size without applying the pixel ratio", () => {
    const { canvas } = setup({ width: 150.4, height: 89.6, devicePixelRatio: 1.5 });
    expect(canvas.width).toBe(150);
    expect(canvas.height).toBe(90);
  });

  it("throws a clear error when WebGL2 is not available", () => {
    const canvas = document.createElement("canvas");
    canvas.getContext("2d");
    expect(() => new GlyphRenderer(canvas)).toThrow(/WebGL2/);
  });
});
