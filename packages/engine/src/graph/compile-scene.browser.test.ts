import { describe, expect, it } from "vitest";
import { hsl, rgb } from "../runtime/context";
import type { GridApi, WallpaperContext } from "../runtime/wallpaper-types";
import {
  compileScene,
  DEFAULT_BG,
  DEFAULT_FG,
  drawFrame,
  type FrameFunction,
  loadFrame,
  makeSprite,
  rowsOf,
  sceneGraph,
  snapshot,
} from "./scene-test-helpers";

const SHAPES = [
  { cols: 1, rows: 1 },
  { cols: 7, rows: 5 },
  { cols: 40, rows: 12 },
];

const RAMP = " .:-=+*#%@";

async function expectSame(code: string, reference: FrameFunction, options = {}) {
  const compiled = await loadFrame(code);
  for (const shape of SHAPES) {
    for (const frame of [0, 1, 17, 240]) {
      const actual = drawFrame(compiled, frame, { shape, ...options });
      const expected = drawFrame(reference, frame, { shape, ...options });
      expect(snapshot(actual.buffers), `${shape.cols}x${shape.rows} frame ${frame}`).toEqual(
        snapshot(expected.buffers),
      );
      expect(actual.warnings).toEqual(expected.warnings);
    }
  }
}

describe("fill layers", () => {
  const nodes = {
    cell: { type: "cell" },
    wave: { type: "multiply", values: { b: 360 } },
    glow: { type: "hsl", values: { s: 1, l: 0.5 } },
    ramp: { type: "ramp" },
    keep: { type: "step", values: { edge: 0.5 } },
    bg: { type: "fill", values: { bg: "#112233" } },
    out: { type: "scene" },
  };
  const links = [
    ["cell.v", "wave.a"],
    ["wave.value", "glow.h"],
    ["glow.value", "bg.fg"],
    ["cell.u", "ramp.t"],
    ["ramp.value", "bg.char"],
    ["cell.v", "keep.x"],
    ["keep.value", "bg.mask"],
    ["bg.layer", "out.layer1"],
  ] as const;

  it("writes the cells one by one, with a per-cell mask, char and colors", async () => {
    const code = compileScene(sceneGraph(nodes, links));
    await expectSame(code, (ctx: WallpaperContext, _state: unknown, grid: GridApi) => {
      for (let y = 0; y < ctx.rows; y++) {
        for (let x = 0; x < ctx.cols; x++) {
          const u = ctx.cols === 1 ? 0 : x / (ctx.cols - 1);
          const v = ctx.rows === 1 ? 0 : y / (ctx.rows - 1);
          if (v < 0.5) continue;
          grid.set(
            x,
            y,
            RAMP[Math.round(Math.min(Math.max(u, 0), 1) * 9)] ?? " ",
            hsl(v * 360, 1, 0.5),
            0x112233,
          );
        }
      }
    });
  });

  it("uses the default colors for an unwired fg and bg", async () => {
    const code = compileScene(
      sceneGraph({ bg: { type: "fill", values: { char: "#" } }, out: { type: "scene" } }, [
        ["bg.layer", "out.layer1"],
      ]),
    );
    const { buffers } = drawFrame(await loadFrame(code), 0, { shape: { cols: 3, rows: 2 } });
    expect(rowsOf(buffers)).toEqual(["###", "###"]);
    expect([...buffers.fg]).toEqual(Array(6).fill(DEFAULT_FG));
    expect([...buffers.bg]).toEqual(Array(6).fill(DEFAULT_BG));
  });

  it("skips a fill whose mask is below one half and draws one whose mask is a per-frame value", async () => {
    const hidden = sceneGraph(
      { bg: { type: "fill", values: { char: "#", mask: 0.4 } }, out: { type: "scene" } },
      [["bg.layer", "out.layer1"]],
    );
    const shown = sceneGraph(
      {
        bg: { type: "fill", values: { char: "#" } },
        gate: { type: "step", values: { edge: 0.5, x: 0.5 } },
        out: { type: "scene" },
      },
      [
        ["gate.value", "bg.mask"],
        ["bg.layer", "out.layer1"],
      ],
    );
    const shape = { cols: 2, rows: 1 };
    expect(rowsOf(drawFrame(await loadFrame(compileScene(hidden)), 0, { shape }).buffers)).toEqual([
      "  ",
    ]);
    expect(rowsOf(drawFrame(await loadFrame(compileScene(shown)), 0, { shape }).buffers)).toEqual([
      "##",
    ]);
  });

  it("draws later layers over earlier ones, and a stack in the order of its inputs", async () => {
    const graph = sceneGraph(
      {
        a: { type: "fill", values: { char: "a" } },
        b: { type: "fill", values: { char: "b", mask: 1 } },
        top: { type: "text", values: { text: "T" } },
        both: { type: "stack" },
        out: { type: "scene" },
      },
      [
        ["b.layer", "both.a"],
        ["a.layer", "both.b"],
        ["both.layer", "out.layer1"],
        ["top.layer", "out.layer2"],
      ],
    );
    const { buffers } = drawFrame(await loadFrame(compileScene(graph)), 0, {
      shape: { cols: 3, rows: 1 },
    });
    expect(rowsOf(buffers)).toEqual(["Taa"]);
  });
});

describe("fill layers painted from a sprite node and per-row and per-column values", () => {
  const ART = ["A B", "CD"];
  const graph = sceneGraph(
    {
      cell: { type: "cell" },
      art: { type: "sprite", values: { art: ART.join("\n"), x: 2, y: 1 } },
      red: { type: "multiply", values: { b: 10 } },
      green: { type: "multiply", values: { b: 20 } },
      blue: { type: "multiply", values: { b: 255 } },
      ink: { type: "rgb" },
      shade: { type: "multiply", values: { b: 360 } },
      glow: { type: "hsl", values: { s: 1, l: 0.5 } },
      paint: { type: "fill" },
      out: { type: "scene" },
    },
    [
      ["art.char", "paint.char"],
      ["art.mask", "paint.mask"],
      ["cell.x", "red.a"],
      ["cell.y", "green.a"],
      ["art.mask", "blue.a"],
      ["red.value", "ink.r"],
      ["green.value", "ink.g"],
      ["blue.value", "ink.b"],
      ["ink.value", "paint.fg"],
      ["cell.v", "shade.a"],
      ["shade.value", "glow.h"],
      ["glow.value", "paint.bg"],
      ["paint.layer", "out.layer1"],
    ],
  );

  it("draws the sprite cells with colors from their own row and column", async () => {
    await expectSame(
      compileScene(graph),
      (ctx: WallpaperContext, _state: unknown, grid: GridApi) => {
        for (let y = 0; y < ctx.rows; y++) {
          for (let x = 0; x < ctx.cols; x++) {
            const glyph = ART[y - 1]?.[x - 2];
            if (glyph === undefined || glyph === " ") continue;
            const v = ctx.rows === 1 ? 0 : y / (ctx.rows - 1);
            grid.set(x, y, glyph, rgb(x * 10, y * 20, 255), hsl(v * 360, 1, 0.5));
          }
        }
      },
    );
  });
});

const FISH = makeSprite("fish", {
  width: 3,
  height: 2,
  chars: ["<> ", " ()"],
  fg: ["ff0000------------", "------123456------"],
  bg: ["00ff00------0000ff", "------------------"],
});

describe("sprite layers", () => {
  const sprites = [FISH];

  function layerGraph(values: Record<string, unknown>, links: readonly [string, string][] = []) {
    return sceneGraph(
      {
        hue: { type: "hsl", values: { h: 200, s: 1, l: 0.5 } },
        layer: { type: "spriteLayer", values },
        out: { type: "scene" },
      },
      [...links, ["layer.layer", "out.layer1"]],
    );
  }

  it("calls grid.sprite with the name, the floored position, flip and tint", async () => {
    const code = compileScene(
      layerGraph({ sprite: "fish", x: 2.7, y: -0.5, flip: 1, tint: "#336699" }),
      ["fish"],
    );
    await expectSame(
      code,
      (ctx, _state, grid) =>
        grid.sprite(ctx.sprites.fish as never, 2.7, -0.5, { flip: true, tint: 0x336699 }),
      { sprites },
    );
  });

  it("leaves the tint out when nothing sets it", async () => {
    const code = compileScene(layerGraph({ sprite: "fish", x: 1 }), ["fish"]);
    await expectSame(
      code,
      (ctx, _state, grid) => grid.sprite(ctx.sprites.fish as never, 1, 0, { flip: false }),
      {
        sprites,
      },
    );
  });

  it("reads a wired position, flip and tint as per-frame values", async () => {
    const code = compileScene(
      sceneGraph(
        {
          lap: { type: "mod", values: { b: 3 } },
          swim: { type: "multiply", values: { b: 10 } },
          back: { type: "step", values: { edge: 1.5 } },
          hue: { type: "hsl", values: { s: 1, l: 0.5 } },
          clock: { type: "time" },
          layer: { type: "spriteLayer", values: { sprite: "fish", y: 3 } },
          out: { type: "scene" },
        },
        [
          ["clock.time", "lap.a"],
          ["lap.value", "swim.a"],
          ["lap.value", "back.x"],
          ["swim.value", "layer.x"],
          ["back.value", "layer.flip"],
          ["clock.time", "hue.h"],
          ["hue.value", "layer.tint"],
          ["layer.layer", "out.layer1"],
        ],
      ),
      ["fish"],
    );
    await expectSame(
      code,
      (ctx, _state, grid) => {
        const lap = ctx.time - 3 * Math.floor(ctx.time / 3);
        grid.sprite(ctx.sprites.fish as never, lap * 10, 3, {
          flip: lap >= 1.5,
          tint: hsl(ctx.time, 1, 0.5),
        });
      },
      { sprites },
    );
  });

  const ART = "<(o)>\n /_\\";

  it("draws art with the tint over the existing cells without touching their background", async () => {
    const code = compileScene(
      sceneGraph(
        {
          back: { type: "fill", values: { char: ".", bg: "#102030" } },
          art: { type: "spriteLayer", values: { art: ART, x: 1, y: 1, tint: "#abcdef" } },
          out: { type: "scene" },
        },
        [
          ["back.layer", "out.layer1"],
          ["art.layer", "out.layer2"],
        ],
      ),
    );
    const { buffers } = drawFrame(await loadFrame(code), 0, { shape: { cols: 8, rows: 4 } });
    expect(rowsOf(buffers)).toEqual(["........", ".<(o)>..", "../_\\...", "........"]);
    expect(buffers.bg[9]).toBe(0x102030);
    expect(buffers.fg[9]).toBe(0xabcdef);
    expect(buffers.fg[8]).toBe(DEFAULT_FG);
    expect(buffers.fg[8 * 2 + 1]).toBe(DEFAULT_FG);
  });

  it("mirrors art and swaps the paired glyphs when flip is on, as the sprite node does", async () => {
    const art = "/=[o>\n {_}\\";
    const code = compileScene(
      sceneGraph(
        {
          lap: { type: "mod", values: { b: 4 } },
          back: { type: "step", values: { edge: 2 } },
          clock: { type: "time" },
          art: { type: "spriteLayer", values: { art, y: 1 } },
          out: { type: "scene" },
        },
        [
          ["clock.time", "lap.a"],
          ["lap.value", "art.x"],
          ["lap.value", "back.x"],
          ["back.value", "art.flip"],
          ["art.layer", "out.layer1"],
        ],
      ),
    );
    await expectSame(code, (ctx, _state, grid) => {
      const lap = ctx.time - 4 * Math.floor(ctx.time / 4);
      const flip = lap >= 2;
      const pairs: Record<string, string> = {
        "(": ")",
        ")": "(",
        "[": "]",
        "]": "[",
        "{": "}",
        "}": "{",
        "<": ">",
        ">": "<",
        "/": "\\",
        "\\": "/",
      };
      const lines = art.split("\n");
      const width = Math.max(...lines.map((line) => line.length));
      lines.forEach((line, row) => {
        const glyphs = [...line.padEnd(width, " ")];
        const shown = flip ? glyphs.map((glyph) => pairs[glyph] ?? glyph).reverse() : glyphs;
        shown.forEach((glyph, column) => {
          if (glyph === " ") return;
          const x = Math.floor(lap) + column;
          const y = 1 + row;
          const below = grid.get(x, y);
          if (below) grid.set(x, y, glyph, undefined, below.bg);
        });
      });
    });
  });

  it("reads a non-finite per-frame input as 0", async () => {
    const hostile = (source: string) =>
      sceneGraph(
        {
          huge: { type: "multiply", values: { a: 1e308, b: 10 } },
          hole: { type: "add" },
          art: { type: "spriteLayer", values: { art: "#" } },
          label: { type: "text", values: { text: "T", y: 1 } },
          out: { type: "scene" },
        },
        [
          ["huge.value", "hole.a"],
          ["huge.value", "hole.b"],
          ...(source === "nan"
            ? ([
                ["hole.value", "art.x"],
                ["hole.value", "art.y"],
                ["hole.value", "label.x"],
              ] as const)
            : ([
                ["huge.value", "art.x"],
                ["huge.value", "art.y"],
                ["huge.value", "label.x"],
              ] as const)),
          ["art.layer", "out.layer1"],
          ["label.layer", "out.layer2"],
        ],
      );
    const shape = { cols: 3, rows: 2 };
    for (const source of ["nan", "infinity"]) {
      const { buffers } = drawFrame(await loadFrame(compileScene(hostile(source))), 0, { shape });
      expect(rowsOf(buffers)).toEqual(["#  ", "T  "]);
    }
  });
});

describe("text layers", () => {
  it("floors the position, clips at the edges and uses the default color", async () => {
    const code = compileScene(
      sceneGraph(
        {
          label: { type: "text", values: { text: "hello", x: -1.5, y: 1.9 } },
          out: { type: "scene" },
        },
        [["label.layer", "out.layer1"]],
      ),
    );
    await expectSame(code, (_ctx, _state, grid) => grid.text(-2, 1, "hello"));
  });
});

describe("hostile strings", () => {
  const TEXT = ["$", "{globalThis.pwned = 1}", "`", " */ </script> \"' \\u0041"].join("");

  it("keeps text and art as data", async () => {
    const art = `${TEXT}\n\`${"{"}`;
    const graph = sceneGraph(
      {
        label: { type: "text", values: { text: TEXT } },
        art: { type: "spriteLayer", values: { art, y: 2 } },
        out: { type: "scene" },
      },
      [
        ["label.layer", "out.layer1"],
        ["art.layer", "out.layer2"],
      ],
    );
    const code = compileScene(graph);
    expect(code).not.toContain("</script>");
    expect(code).not.toContain(TEXT);
    const { buffers } = drawFrame(await loadFrame(code), 0, { shape: { cols: 80, rows: 4 } });
    expect(Reflect.get(globalThis, "pwned")).toBeUndefined();
    const rows = rowsOf(buffers);
    expect(rows[0]?.trimEnd()).toBe(TEXT);
    expect(rows[2]?.replaceAll(" ", "")).toBe(TEXT.replaceAll(" ", ""));
    expect(rows[3]?.trimEnd()).toBe("`{");
  });
});
