import { assert, describe, expect, it } from "vitest";
import { compileGraph } from "./compile-graph";
import { buildGraph, compileOrThrow, manifestWith } from "./compile-test-helpers";
import { parseGraph } from "./graph";
import { SPEC_EXAMPLE_GRAPH } from "./spec-example.fixture";

function specExample() {
  const parsed = parseGraph(SPEC_EXAMPLE_GRAPH);
  assert(parsed.ok, "the spec example must parse");
  return parsed.value;
}

describe("compileGraph", () => {
  it("returns the validation errors and no code", () => {
    const graph = buildGraph({ a: ["add"] }, []);
    const result = compileGraph(graph, manifestWith());
    assert(!result.ok, "a graph without output must not compile");
    expect(result.error).toEqual([
      { node: null, port: null, path: "nodes", message: "needs one output node" },
    ]);
  });

  it("compiles the spec example to a cell-mode module", () => {
    const code = compileOrThrow(specExample());
    expect(code).toContain("export function main(cell, ctx) {");
    expect(code).toContain("return { char: n5_value, fg: n6_value };");
    expect(code).not.toMatch(/\/\/|\/\*/);
  });

  it("is deterministic, byte for byte", () => {
    expect(compileOrThrow(specExample())).toBe(compileOrThrow(specExample()));
  });

  it("includes only the helpers and tables the reachable nodes use", () => {
    const graph = buildGraph(
      {
        out: ["output", { char: "z" }],
        loose: ["noise"],
        looseRamp: ["ramp", { chars: "abc" }],
      },
      [["loose.value", "looseRamp.t"]],
    );
    const code = compileOrThrow(graph);
    expect(code).not.toContain("noise");
    expect(code).not.toContain("abc");
    expect(code).toBe(`export function main(cell, ctx) {\n  return { char: "z" };\n}\n`);
  });

  it("orders nodes topologically, breaking ties by array position", () => {
    const graph = buildGraph(
      {
        out: ["output"],
        ramp: ["ramp"],
        sum: ["add"],
        second: ["add", { a: 2 }],
        first: ["add", { a: 1 }],
      },
      [
        ["first.value", "sum.a"],
        ["second.value", "sum.b"],
        ["sum.value", "ramp.t"],
        ["ramp.value", "out.char"],
      ],
    );
    const code = compileOrThrow(graph);
    const order = ["n3_value", "n4_value", "n2_value", "n1_value"].map((name) =>
      code.indexOf(`const ${name} =`),
    );
    expect(order.every((position) => position >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("names identifiers by position, never by node id or port name", () => {
    const graph = buildGraph({ "weird-id_1": ["add"], ramp: ["ramp"], out: ["output"] }, [
      ["weird-id_1.value", "ramp.t"],
      ["ramp.value", "out.char"],
    ]);
    const code = compileOrThrow(graph);
    expect(code).toContain("const n0_value =");
    expect(code).not.toContain("weird");
  });

  it("writes numbers and colors as exact literals", () => {
    const graph = buildGraph(
      {
        a: ["add", { a: -0, b: -2.5 }],
        b: ["add", { a: 1e-7, b: 1e21 }],
        ramp: ["ramp"],
        out: ["output", { fg: "#0A0b0C" }],
      },
      [
        ["a.value", "b.a"],
        ["b.value", "ramp.t"],
        ["ramp.value", "out.char"],
      ],
    );
    const code = compileOrThrow(graph);
    expect(code).toContain("const n0_value = (-0) + (-2.5);");
    expect(code).toContain("const n1_value = n0_value + 1e+21;");
    expect(code).toContain("fg: 0x0a0b0c");
  });
});

describe("compileGraph with a graph that skipped the parser", () => {
  it("turns hand made values into plain data", () => {
    const hostile = "0);globalThis.pwned=1;(0";
    const graph = buildGraph(
      {
        stops: [
          "gradient",
          {
            stops: [
              { at: 0, color: "#000000" },
              { at: 1, color: "#ffffff" },
            ],
          },
        ],
        amount: ["number", { value: 1 }],
        tint: ["color", { value: "#123456" }],
        out: ["output"],
      },
      [
        ["amount.value", "stops.t"],
        ["stops.value", "out.fg"],
      ],
    );
    const forged = {
      ...graph,
      nodes: graph.nodes.map((node) => {
        if (node.type === "gradient") {
          const stops = [
            { at: hostile, color: "#000000" },
            { at: 1, color: hostile },
          ];
          return { ...node, values: { stops } };
        }
        if (node.type === "number") return { ...node, values: { value: hostile } };
        return node;
      }),
    } as never;
    const code = compileOrThrow(forged);
    expect(code).not.toContain("pwned");
    expect(code).toContain("const n0_positions = [0, 1];");
    expect(code).toContain("const n0_colors = [0x000000, 0x000000];");
  });
});
