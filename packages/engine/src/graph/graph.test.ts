import { assert, describe, expect, it } from "vitest";
import { parseGraph } from "./graph";
import { SPEC_EXAMPLE_GRAPH } from "./spec-example.fixture";

function clone(): typeof SPEC_EXAMPLE_GRAPH {
  return structuredClone(SPEC_EXAMPLE_GRAPH);
}

function rejection(json: unknown) {
  const result = parseGraph(json);
  assert(!result.ok, "expected the graph to be rejected");
  return result.error;
}

function withNode(node: Record<string, unknown>) {
  const graph = clone();
  return { ...graph, nodes: [...graph.nodes, node], edges: graph.edges };
}

function onlyNode(node: Record<string, unknown>) {
  return { graphVersion: 1, nodes: [node], edges: [] };
}

function valueError(type: string, values: Record<string, unknown>) {
  return rejection(onlyNode({ id: "n", type, position: { x: 0, y: 0 }, values }));
}

function accepts(type: string, values: Record<string, unknown>) {
  const result = parseGraph(onlyNode({ id: "n", type, position: { x: 0, y: 0 }, values }));
  expect(result.ok).toBe(true);
}

describe("parseGraph", () => {
  it("accepts the example of the spec", () => {
    const result = parseGraph(SPEC_EXAMPLE_GRAPH);
    assert(result.ok, "the spec example must parse");
    expect(result.value.nodes).toHaveLength(8);
    expect(result.value.edges).toHaveLength(8);
    expect(result.value.nodes[4]?.values).toEqual({ inMin: -1, inMax: 1 });
  });

  it("accepts a graph without output, which is a wiring error and not a parse error", () => {
    const graph = onlyNode({ id: "a", type: "time", position: { x: 0, y: 0 } });
    expect(parseGraph(graph).ok).toBe(true);
  });

  it("rejects what is not an object or has the wrong version", () => {
    expect(rejection(null)[0]?.path).toBe("");
    expect(rejection([])).toHaveLength(1);
    expect(rejection({ ...clone(), graphVersion: 3 })[0]).toMatchObject({
      path: "graphVersion",
      message: "must be 1 or 2",
    });
    expect(rejection({ nodes: [], edges: [] }).map((e) => e.path)).toContain("graphVersion");
  });

  it("limits nodes to 1..256 and edges to 0..1024", () => {
    expect(rejection({ graphVersion: 1, nodes: [], edges: [] })[0]?.path).toBe("nodes");
    const node = (i: number) => ({ id: `n${i}`, type: "time", position: { x: 0, y: 0 } });
    const many = Array.from({ length: 257 }, (_, i) => node(i));
    expect(rejection({ graphVersion: 1, nodes: many, edges: [] })[0]?.path).toBe("nodes");
    const full = many.slice(0, 256);
    expect(parseGraph({ graphVersion: 1, nodes: full, edges: [] }).ok).toBe(true);
    const edge = { from: { node: "n0", port: "time" }, to: { node: "n1", port: "x" } };
    const tooManyEdges = Array.from({ length: 1025 }, () => edge);
    expect(rejection({ graphVersion: 1, nodes: full, edges: tooManyEdges })[0]?.path).toBe("edges");
    const maxEdges = tooManyEdges.slice(0, 1024);
    expect(parseGraph({ graphVersion: 1, nodes: full, edges: maxEdges }).ok).toBe(true);
  });

  it("requires ids that match the rule and are unique", () => {
    for (const id of ["", "a b", "a.b", "x".repeat(33), "é", 3]) {
      const errors = rejection(withNode({ id, type: "time", position: { x: 0, y: 0 } }));
      expect(errors[0]?.path).toBe("nodes.8.id");
    }
    const duplicated = rejection(withNode({ id: "cell", type: "time", position: { x: 0, y: 0 } }));
    expect(duplicated[0]).toMatchObject({ node: "cell", path: "nodes.8.id" });
    expect(duplicated[0]?.message).toContain("more than one");
    expect(
      parseGraph(withNode({ id: "x".repeat(32), type: "time", position: { x: 0, y: 0 } })).ok,
    ).toBe(true);
  });

  it("rejects a type outside the catalog, including inherited property names", () => {
    for (const type of ["blur", "toString", "__proto__", "Add"]) {
      const errors = rejection(withNode({ id: "z", type, position: { x: 0, y: 0 } }));
      expect(errors[0]?.path).toBe("nodes.8.type");
    }
  });

  it("requires a finite position", () => {
    for (const position of [{ x: 1 }, { x: "1", y: 2 }, null, undefined]) {
      const errors = rejection(withNode({ id: "z", type: "time", position }));
      expect(errors[0]?.path.startsWith("nodes.8.position")).toBe(true);
    }
    expect(parseGraph(withNode({ id: "z", type: "time", position: { x: -5.5, y: 1e9 } })).ok).toBe(
      true,
    );
  });

  it("rejects value keys that are not an input or value of the node", () => {
    const errors = valueError("add", { c: 1 });
    expect(errors[0]).toMatchObject({ node: "n", port: "c", path: "nodes.0.values.c" });
    expect(valueError("number", { a: 1 })).toHaveLength(1);
    expect(valueError("add", { toString: 1 })).toHaveLength(1);
  });

  it("does not let __proto__ in values slip through", () => {
    const json = JSON.parse(
      '{"graphVersion":1,"nodes":[{"id":"n","type":"add","position":{"x":0,"y":0},"values":{"__proto__":1}}],"edges":[]}',
    );
    expect(parseGraph(json).ok).toBe(false);
  });

  it("checks number inputs and values", () => {
    accepts("add", { a: 1.5, b: -2 });
    accepts("number", { value: 0 });
    for (const bad of ["1", null, true, [1]]) {
      expect(valueError("add", { a: bad })[0]?.path).toBe("nodes.0.values.a");
    }
    expect(valueError("number", { value: "1" })).toHaveLength(1);
  });

  it("checks colors as #rgb or #rrggbb", () => {
    accepts("color", { value: "#abc" });
    accepts("color", { value: "#A1B2C3" });
    accepts("mixColor", { a: "#000", b: "#fff" });
    for (const bad of ["abc", "#abcd", "#12345g", 0xff0000, "red"]) {
      expect(valueError("color", { value: bad })).toHaveLength(1);
    }
  });

  it("checks chars as one printable code point of the BMP, not wide", () => {
    accepts("char", { value: "#" });
    accepts("char", { value: " " });
    accepts("char", { value: "█" });
    accepts("switchChar", { a: "?", b: "⣿" });
    for (const bad of ["", "ab", "字", "😀", "𝄞", "\n", "\u0000"]) {
      expect(valueError("char", { value: bad })).toHaveLength(1);
    }
  });

  it("checks ramp chars as 1 to 64 code points on a single line", () => {
    accepts("ramp", { chars: "ab" });
    accepts("ramp", { chars: "x".repeat(64) });
    for (const bad of ["", "x".repeat(65), "a\nb", "😀", "字", "a\tb", "\r"]) {
      expect(valueError("ramp", { chars: bad })).toHaveLength(1);
    }
  });

  it("checks sprite art as 0 to 64 lines of up to 160 code points", () => {
    accepts("sprite", { art: "<><" });
    accepts("sprite", { art: Array.from({ length: 64 }, () => "x".repeat(160)).join("\n") });
    accepts("sprite", { art: "" });
    expect(
      valueError("sprite", { art: Array.from({ length: 65 }, () => "x").join("\n") }),
    ).toHaveLength(1);
    expect(valueError("sprite", { art: "x".repeat(161) })).toHaveLength(1);
    expect(valueError("sprite", { art: `ok\n${"x".repeat(161)}` })).toHaveLength(1);
    expect(valueError("sprite", { art: 3 })).toHaveLength(1);
    accepts("sprite", { art: " /\\\n(  )\n█⣿" });
    for (const bad of ["a\r\nb", "a😀", "字", "a\tb"]) {
      expect(valueError("sprite", { art: bad })).toHaveLength(1);
    }
  });

  it("checks gradient stops", () => {
    const stop = (at: number, color = "#000000") => ({ at, color });
    accepts("gradient", { stops: [stop(0), stop(1)] });
    accepts("gradient", { stops: [stop(0.5), stop(0.5)] });
    accepts("gradient", { stops: Array.from({ length: 8 }, (_, i) => stop(i / 7)) });
    const bad = [
      [stop(0)],
      Array.from({ length: 9 }, (_, i) => stop(i / 8)),
      [stop(0), stop(1.1)],
      [stop(-0.1), stop(1)],
      [stop(0.8), stop(0.2)],
      [stop(0), stop(1, "blue")],
      "0,1",
      [{ at: "0", color: "#000" }, stop(1)],
    ];
    for (const stops of bad) {
      expect(valueError("gradient", { stops })).toHaveLength(1);
    }
  });

  it("says a non-finite number is not a finite number", () => {
    for (const bad of [Number.POSITIVE_INFINITY, Number.NaN]) {
      const inValue = valueError("add", { a: bad });
      expect(inValue[0]?.message).toBe("must be a finite number");
      const inStop = valueError("gradient", {
        stops: [
          { at: bad, color: "#000" },
          { at: 1, color: "#000" },
        ],
      });
      expect(inStop[0]?.message).toBe("stop at must be a finite number");
      const inPosition = rejection(onlyNode({ id: "n", type: "time", position: { x: bad, y: 0 } }));
      expect(inPosition[0]).toMatchObject({
        path: "nodes.0.position.x",
        message: "must be a finite number",
      });
    }
  });

  it("drops unknown keys of a stop", () => {
    const result = parseGraph(
      onlyNode({
        id: "n",
        type: "gradient",
        position: { x: 0, y: 0 },
        values: {
          stops: [
            { at: 0, color: "#000", evil: { x: 1 } },
            { at: 1, color: "#fff" },
          ],
        },
      }),
    );
    assert(result.ok);
    expect(result.value.nodes[0]?.values?.stops).toEqual([
      { at: 0, color: "#000" },
      { at: 1, color: "#fff" },
    ]);
  });

  it("returns an error, and does not throw, for sparse stops", () => {
    const sparse = new Array(2);
    sparse[1] = { at: 1, color: "#fff" };
    for (const stops of [new Array(2), sparse]) {
      expect(valueError("gradient", { stops })).toHaveLength(1);
    }
  });

  it("uses the singular when a limit is 1", () => {
    expect(valueError("ramp", { chars: "a\nb" })[0]?.message).toBe("must have at most 1 line");
    expect(valueError("ramp", { chars: "" })[0]?.message).toBe("must have at least 1 character");
  });

  it("names the expected type when a value has the wrong type", () => {
    expect(valueError("color", { value: 3 })[0]?.message).toBe("must be a color like #rrggbb");
    expect(valueError("char", { value: 3 })[0]?.message).toBe("must be a single character");
    expect(valueError("param", { name: 3 })[0]?.message).toBe("must be the name of a parameter");
    expect(valueError("ramp", { chars: 3 })[0]?.message).toBe("must be text");
  });

  it("rejects a node that is not an object without throwing", () => {
    const valid = { id: "a", type: "time", position: { x: 0, y: 0 } };
    const sparse = new Array(1);
    for (const nodes of [[null], [valid, null], [undefined], [3], sparse]) {
      const errors = rejection({ graphVersion: 1, nodes, edges: [] });
      expect(errors.length).toBeGreaterThan(0);
    }
  });

  it("returns an error for input that throws when read", () => {
    const hostile = {
      graphVersion: 1,
      get nodes(): unknown {
        throw new Error("boom");
      },
      edges: [],
    };
    expect(rejection(hostile)).toEqual([
      { node: null, port: null, path: "", message: "could not be read" },
    ]);
  });

  it("says a stop that is not an object must be one", () => {
    const sparse = new Array(2);
    for (const stops of [sparse, [3, 4], [null, null]]) {
      expect(valueError("gradient", { stops })[0]?.message).toBe(
        "stop must be an object with at and color",
      );
    }
  });

  it("checks the param name as a string of 1 to 32 characters", () => {
    accepts("param", { name: "speed" });
    for (const bad of ["", "x".repeat(33), 1]) {
      expect(valueError("param", { name: bad })).toHaveLength(1);
    }
  });

  it("rejects edges that point at nodes that do not exist", () => {
    const graph = clone();
    graph.edges.push({ from: { node: "ghost", port: "value" }, to: { node: "out", port: "bg" } });
    graph.edges.push({ from: { node: "cell", port: "x" }, to: { node: "phantom", port: "x" } });
    const errors = rejection(graph);
    expect(errors).toHaveLength(2);
    expect(errors[0]).toMatchObject({ node: "ghost", port: "value", path: "edges.8.from.node" });
    expect(errors[1]).toMatchObject({ node: "phantom", port: "x", path: "edges.9.to.node" });
  });

  it("reports errors in the order of the graph and at most 50", () => {
    const nodes = Array.from({ length: 80 }, (_, i) => ({
      id: `n${i}`,
      type: "add",
      position: { x: 0, y: 0 },
      values: { a: "bad" },
    }));
    const errors = rejection({ graphVersion: 1, nodes, edges: [] });
    expect(errors).toHaveLength(50);
    expect(errors.map((e) => e.node)).toEqual(nodes.slice(0, 50).map((n) => n.id));
  });
});
