import { describe, expect, it } from "vitest";
import type { NodeType } from "./catalog";
import {
  buildGraph,
  compileOrThrow,
  DEMO_PARAMS,
  evaluateNode,
  loadMain,
  makeCell,
  makeContext,
  manifestWith,
  probeGraph,
  probeModule,
  readNonFiniteInput,
  runGraph,
} from "./compile-test-helpers";

type Case = [type: NodeType, values: Record<string, number>, expected: number];

const MATH_CASES: Case[] = [
  ["add", { a: 2, b: 3 }, 5],
  ["add", {}, 0],
  ["subtract", { a: 2, b: 3 }, -1],
  ["multiply", { a: 4 }, 4],
  ["multiply", { a: 2, b: 3 }, 6],
  ["divide", { a: 6, b: 3 }, 2],
  ["divide", { a: 6, b: 0 }, 0],
  ["divide", { a: 6, b: -0 }, 0],
  ["divide", { a: 6 }, 6],
  ["mod", { a: 7, b: 3 }, 1],
  ["mod", { a: -1, b: 3 }, 2],
  ["mod", { a: 5.5, b: -2 }, -0.5],
  ["mod", { a: 5, b: 0 }, 0],
  ["power", { a: 2, b: 10 }, 1024],
  ["power", { a: 0, b: -1 }, 0],
  ["power", { a: -8, b: 1 / 3 }, 0],
  ["power", { a: 10, b: 400 }, 0],
  ["sqrt", { x: 9 }, 3],
  ["sqrt", { x: -4 }, 0],
  ["sin", { x: 0 }, 0],
  ["sin", { x: Math.PI / 2 }, 1],
  ["cos", { x: 0 }, 1],
  ["abs", { x: -3 }, 3],
  ["floor", { x: -1.5 }, -2],
  ["fract", { x: -0.25 }, 0.75],
  ["fract", { x: 1.25 }, 0.25],
  ["min", { a: 2, b: -2 }, -2],
  ["max", { a: 2, b: -2 }, 2],
  ["clamp", { x: 5 }, 1],
  ["clamp", { x: -1 }, 0],
  ["clamp", { x: 5, min: 2, max: 9 }, 5],
  ["mix", { a: 0, b: 10, t: 0.25 }, 2.5],
  ["mix", {}, 0.5],
  ["step", { edge: 0.5, x: 0.5 }, 1],
  ["step", { edge: 0.5, x: 0.49 }, 0],
  ["smoothstep", { x: 0.5 }, 0.5],
  ["smoothstep", { x: 0.25 }, 0.15625],
  ["smoothstep", { x: -3 }, 0],
  ["smoothstep", { x: 3 }, 1],
  ["smoothstep", { edge0: 2, edge1: 2, x: 1 }, 0],
  ["smoothstep", { edge0: 2, edge1: 2, x: 2 }, 1],
  ["remap", { x: 5, inMax: 10, outMax: 100 }, 50],
  ["remap", { x: 20, inMax: 10, outMin: 1, outMax: 3 }, 5],
  ["remap", { x: 7, inMin: 3, inMax: 3, outMin: 9, outMax: 100 }, 9],
  ["distance", { x2: 3, y2: 4 }, 5],
  ["distance", { x1: 1, y1: 1, x2: -2, y2: -3 }, 5],
];

describe("compiled math nodes", () => {
  it.each(MATH_CASES)("%s %j gives %j", async (type, values, expected) => {
    expect(await evaluateNode(type, values)).toBeCloseTo(expected, 12);
  });

  it("writes -0, tiny and huge numbers back exactly", async () => {
    const negativeZero = await evaluateNode("add", { a: -0, b: -0 });
    expect(Object.is(negativeZero, -0)).toBe(true);
    for (const value of [1e-7, 1.5e300, 2 ** 53, 123456789012345680000, -4.5e-10, 0.1]) {
      expect(await evaluateNode("add", { a: value, b: 0 })).toBe(value);
    }
  });
});

describe("compiled color nodes", () => {
  it("calls ctx.hsl and ctx.rgb with the input values", async () => {
    const calls: unknown[] = [];
    const context = {
      hsl: (...args: number[]) => calls.push(["hsl", ...args]),
      rgb: (...args: number[]) => calls.push(["rgb", ...args]),
    };
    await evaluateNode("hsl", { h: 400, s: 0.25 }, { context });
    await evaluateNode("rgb", { g: 12 }, { context });
    expect(calls).toEqual([
      ["hsl", 400, 0.25, 0.5],
      ["rgb", 255, 12, 255],
    ]);
  });

  it("mixes colors per channel with rounding and a clamped t", async () => {
    expect(await evaluateNode("mixColor", {})).toBe(0x808080);
    expect(await evaluateNode("mixColor", { a: "#102030", b: "#f0e0d0", t: 0.3 })).toBe(0x535a60);
    expect(await evaluateNode("mixColor", { t: 5 })).toBe(0xffffff);
    expect(await evaluateNode("mixColor", { t: -5 })).toBe(0x000000);
    expect(await evaluateNode("mixColor", { a: "#f00", b: "#00f", t: 0 })).toBe(0xff0000);
  });

  it("interpolates gradient stops and holds the ends", async () => {
    const stops = [
      { at: 0.25, color: "#000000" },
      { at: 0.5, color: "#ff0000" },
      { at: 0.5, color: "#00ff00" },
      { at: 1, color: "#0000ff" },
    ];
    const at = (t: number) => evaluateNode("gradient", { t, stops });
    expect(await at(-1)).toBe(0x000000);
    expect(await at(0.25)).toBe(0x000000);
    expect(await at(0.375)).toBe(0x800000);
    expect(await at(0.5)).toBe(0x00ff00);
    expect(await at(0.75)).toBe(0x008080);
    expect(await at(1)).toBe(0x0000ff);
    expect(await at(9)).toBe(0x0000ff);
  });

  it("uses the default black to white gradient", async () => {
    expect(await evaluateNode("gradient", { t: 0.5 })).toBe(0x808080);
  });
});

describe("compiled char nodes", () => {
  it("picks ramp characters with a clamped, rounded t", async () => {
    const at = (t: number, chars?: string) =>
      evaluateNode("ramp", chars === undefined ? { t } : { t, chars });
    expect(await at(0)).toBe(" ");
    expect(await at(1)).toBe("@");
    expect(await at(0.5)).toBe("+");
    expect(await at(7)).toBe("@");
    expect(await at(-7)).toBe(" ");
    expect(await at(0.6, "abc")).toBe("b");
    expect(await at(0.9, "x")).toBe("x");
    expect(await at(1, "ab│█")).toBe("█");
  });

  it("switches on when >= 0.5", async () => {
    expect(await evaluateNode("switchNumber", { when: 0.5, a: 7, b: 9 })).toBe(7);
    expect(await evaluateNode("switchNumber", { when: 0.49, a: 7, b: 9 })).toBe(9);
    expect(await evaluateNode("switchColor", { when: 1 })).toBe(0xffffff);
    expect(await evaluateNode("switchColor", { when: 0 })).toBe(0x000000);
    expect(await evaluateNode("switchChar", { when: 1, a: "x", b: "y" })).toBe("x");
    expect(await evaluateNode("switchChar", { when: -1, a: "x", b: "y" })).toBe("y");
  });
});

describe("compiled sources and output", () => {
  it("reads cell and ctx fields", async () => {
    const graph = buildGraph(
      {
        cell: ["cell"],
        time: ["time"],
        sum: ["add"],
        mixed: ["add"],
        out: ["output"],
        ramp: ["ramp", { chars: "0123456789" }],
        unit: ["divide", { b: 100 }],
      },
      [
        ["cell.cols", "sum.a"],
        ["cell.aspect", "sum.b"],
        ["sum.value", "mixed.a"],
        ["time.frame", "mixed.b"],
        ["mixed.value", "unit.a"],
        ["unit.value", "ramp.t"],
        ["ramp.value", "out.char"],
      ],
    );
    expect(await runGraph(graph, { context: { cols: 10, aspect: 0.5, frame: 40 } })).toEqual({
      char: "5",
    });
  });

  it("reads cell and time outputs", async () => {
    const graph = buildGraph(
      {
        cell: ["cell"],
        time: ["time"],
        a: ["add"],
        b: ["add"],
        c: ["add"],
        hue: ["hsl"],
        out: ["output"],
      },
      [
        ["cell.x", "a.a"],
        ["cell.y", "a.b"],
        ["cell.u", "b.a"],
        ["cell.v", "b.b"],
        ["time.time", "c.a"],
        ["cell.rows", "c.b"],
        ["a.value", "hue.h"],
        ["b.value", "hue.s"],
        ["c.value", "hue.l"],
        ["hue.value", "out.fg"],
      ],
    );
    const hsl = (...args: number[]) => args as unknown as number;
    const result = await runGraph(graph, {
      cell: { x: 3, y: 4, u: 0.25, v: 0.5 },
      context: { time: 1.5, rows: 20, hsl },
    });
    expect(result).toEqual({ char: " ", fg: [7, 0.75, 21.5] });
  });

  it("leaves fg and bg out unless wired or set, and uses constants", async () => {
    expect(await runGraph(buildGraph({ out: ["output"] }, []))).toEqual({ char: " " });
    const fixed = buildGraph({ out: ["output", { char: "x", fg: "#ABC", bg: "#010203" }] }, []);
    expect(await runGraph(fixed)).toEqual({ char: "x", fg: 0xaabbcc, bg: 0x010203 });
    const sources = buildGraph(
      { c: ["char", { value: "q" }], k: ["color", { value: "#102030" }], out: ["output"] },
      [
        ["c.value", "out.char"],
        ["k.value", "out.bg"],
      ],
    );
    expect(await runGraph(sources)).toEqual({ char: "q", bg: 0x102030 });
  });
});

describe("compiled param nodes", () => {
  const manifest = manifestWith(DEMO_PARAMS);
  const params = { speed: 3, flag: true, mode: "c", tint: 0x123456 };

  function numeric(name: string) {
    return buildGraph(
      {
        param: ["param", { name }],
        plus: ["add"],
        ramp: ["ramp"],
        out: ["output"],
      },
      [
        ["param.value", "plus.a"],
        ["plus.value", "ramp.t"],
        ["ramp.value", "out.char"],
      ],
    );
  }

  const read = (name: string, overrides: Record<string, unknown> = {}) =>
    probeGraph(numeric(name), "n1_value", {
      manifest,
      context: { params: { ...params, ...overrides } },
    });

  it("reads ctx.params on every call", async () => {
    const main = await loadMain(
      probeModule(compileOrThrow(numeric("speed"), manifest), "n1_value"),
    );
    const live = { ...params };
    expect(main(makeCell(), makeContext({ params: live }))).toBe(3);
    live.speed = 7.5;
    expect(main(makeCell(), makeContext({ params: live }))).toBe(7.5);
  });

  it("turns booleans into 1 or 0", async () => {
    expect(await read("flag")).toBe(1);
    expect(await read("flag", { flag: false })).toBe(0);
  });

  it("turns selects into the index of the option", async () => {
    expect(await read("mode", { mode: "a" })).toBe(0);
    expect(await read("mode", { mode: "b" })).toBe(1);
    expect(await read("mode")).toBe(2);
  });

  it("passes colors through", async () => {
    const graph = buildGraph({ param: ["param", { name: "tint" }], out: ["output"] }, [
      ["param.value", "out.fg"],
    ]);
    expect(await runGraph(graph, { manifest, context: { params } })).toEqual({
      char: " ",
      fg: 0x123456,
    });
  });
});

describe("compiled nodes that turn numbers into characters or colors", () => {
  const CASES: [NodeType, Record<string, unknown>, string][] = [
    ["ramp", {}, "t"],
    ["hsl", {}, "h"],
    ["hsl", {}, "s"],
    ["hsl", {}, "l"],
    ["rgb", { r: 10, g: 20, b: 30 }, "r"],
    ["rgb", { r: 10, g: 20, b: 30 }, "g"],
    ["rgb", { r: 10, g: 20, b: 30 }, "b"],
    ["mixColor", {}, "t"],
    ["gradient", {}, "t"],
  ];

  it.each(CASES)("%s reads NaN and infinity on %s * as 0", async (type, values, input) => {
    const { actual, expected } = await readNonFiniteInput(type, values, input);
    expect(actual).toEqual([expected, expected, expected]);
  });

  it("survives a chain that overflows to infinity and then turns into NaN", async () => {
    const graph = buildGraph(
      {
        tiny: ["divide", { a: 1, b: 5e-324 }],
        wave: ["sin"],
        ramp: ["ramp"],
        out: ["output"],
      },
      [
        ["tiny.value", "wave.x"],
        ["wave.value", "ramp.t"],
        ["ramp.value", "out.char"],
      ],
    );
    expect(await runGraph(graph)).toEqual({ char: " " });
  });
});
