import { assert, describe, expect, it } from "vitest";
import { type Manifest, parseManifest } from "../manifest/manifest";
import { validateGraph } from "./check-graph";
import { type Graph, parseGraph } from "./graph";
import { graphRates } from "./rate";

type Wire = readonly [string, string, string, string];

function manifest(): Manifest {
  const result = parseManifest({
    apiVersion: 1,
    id: "demo",
    name: "Demo",
    version: "1.0.0",
    author: "Me",
  });
  assert(result.ok, "manifest must parse");
  return result.value;
}

function graphOf(nodes: Record<string, string>, wires: readonly Wire[]): Graph {
  const result = parseGraph({
    graphVersion: 2,
    nodes: [
      ...Object.entries(nodes).map(([id, type]) => ({
        id,
        type,
        position: { x: 0, y: 0 },
        ...(type === "spriteLayer" ? { values: { art: "><>" } } : {}),
      })),
      { id: "out", type: "scene", position: { x: 0, y: 0 } },
    ],
    edges: wires.map(([fromNode, fromPort, toNode, toPort]) => ({
      from: { node: fromNode, port: fromPort },
      to: { node: toNode, port: toPort },
    })),
  });
  assert(result.ok, "the graph must parse");
  return result.value;
}

describe("graphRates", () => {
  it("marks x, y, u and v of the cell as per cell and the rest as per frame", () => {
    const rates = graphRates(graphOf({ cell: "cell", time: "time" }, []));
    for (const port of ["x", "y", "u", "v"]) expect(rates("cell", port)).toBe("cell");
    for (const port of ["cols", "rows", "aspect"]) expect(rates("cell", port)).toBe("frame");
    expect(rates("time", "time")).toBe("frame");
  });

  it("carries the cell rate along links, through every output of a node", () => {
    const rates = graphOf(
      { cell: "cell", time: "time", sum: "add", wave: "wave", pp: "pingpong", tidy: "floor" },
      [
        ["cell", "u", "sum", "a"],
        ["time", "time", "sum", "b"],
        ["sum", "value", "wave", "phase"],
        ["time", "time", "pp", "from"],
        ["cell", "cols", "tidy", "x"],
      ],
    );
    const rate = graphRates(rates);
    expect(rate("sum", "value")).toBe("cell");
    expect(rate("wave", "value")).toBe("cell");
    expect(rate("pp", "value")).toBe("frame");
    expect(rate("pp", "back")).toBe("frame");
    expect(rate("tidy", "value")).toBe("frame");
  });

  it("rates each output by the inputs it depends on", () => {
    const rate = graphRates(
      graphOf({ cell: "cell", w: "wander", pp: "pingpong", tidy: "floor" }, [
        ["cell", "u", "w", "x"],
        ["cell", "u", "pp", "from"],
        ["cell", "u", "tidy", "x"],
      ]),
    );
    expect(rate("w", "x")).toBe("cell");
    expect(rate("w", "y")).toBe("frame");
    expect(rate("pp", "value")).toBe("cell");
    expect(rate("pp", "back")).toBe("frame");
    expect(rate("tidy", "value")).toBe("cell");
  });

  it("marks wander y and pingpong back as per cell when their own inputs are", () => {
    const rate = graphRates(
      graphOf({ cell: "cell", w: "wander", pp: "pingpong" }, [
        ["cell", "v", "w", "radius"],
        ["cell", "u", "pp", "period"],
      ]),
    );
    expect(rate("w", "x")).toBe("cell");
    expect(rate("w", "y")).toBe("cell");
    expect(rate("pp", "back")).toBe("cell");
    expect(rate("pp", "value")).toBe("cell");
  });

  it("marks every output of a sprite node as per cell", () => {
    const rate = graphRates(graphOf({ art: "sprite" }, []));
    expect(rate("art", "char")).toBe("cell");
    expect(rate("art", "mask")).toBe("cell");
  });

  it("gives layer ports no rate", () => {
    const rate = graphRates(
      graphOf({ cell: "cell", bg: "fill", both: "stack" }, [
        ["cell", "u", "bg", "mask"],
        ["bg", "layer", "both", "a"],
      ]),
    );
    expect(rate("bg", "layer")).toBe("none");
    expect(rate("both", "layer")).toBe("none");
  });

  it("does not hang on a cycle", () => {
    const rate = graphRates(
      graphOf({ a: "add", b: "add" }, [
        ["a", "value", "b", "a"],
        ["b", "value", "a", "a"],
      ]),
    );
    expect(rate("a", "value")).toBe("frame");
  });
});

describe("validateGraph rates", () => {
  const nodes = { cell: "cell", fish: "spriteLayer", sum: "add", hue: "hsl" };

  it("refuses cell.u on spriteLayer.x with depends on the cell", () => {
    const graph = graphOf(nodes, [["cell", "u", "fish", "x"]]);
    expect(validateGraph(graph, manifest())).toEqual([
      {
        node: "fish",
        port: "x",
        path: "edges.0.to.port",
        message: "depends on the cell, but this input takes one value per frame",
      },
    ]);
  });

  it("accepts cell.cols on spriteLayer.x", () => {
    const graph = graphOf(nodes, [["cell", "cols", "fish", "x"]]);
    expect(validateGraph(graph, manifest())).toEqual([]);
  });

  it("follows the rate through other nodes", () => {
    const graph = graphOf(nodes, [
      ["cell", "y", "sum", "a"],
      ["sum", "value", "hue", "h"],
      ["hue", "value", "fish", "tint"],
    ]);
    const [error, ...rest] = validateGraph(graph, manifest());
    expect(rest).toEqual([]);
    expect(error).toMatchObject({ node: "fish", port: "tint", path: "edges.2.to.port" });
  });

  it("refuses the sprite node outputs where a frame value is needed", () => {
    const graph = graphOf({ art: "sprite", note: "text", rain: "particles" }, [
      ["art", "mask", "note", "x"],
      ["art", "char", "rain", "char"],
    ]);
    const errors = validateGraph(graph, manifest()).filter((e) => e.path.startsWith("edges"));
    expect(errors.map((e) => `${e.node}.${e.port}: ${e.message}`)).toEqual([
      "note.x: depends on the cell, but this input takes one value per frame",
      "rain.char: depends on the cell, but this input takes one value per frame",
    ]);
  });

  it("reports one error per port when the link has a type error too", () => {
    const graph = graphOf({ cell: "cell", fish: "spriteLayer", hue: "hsl" }, [
      ["cell", "u", "fish", "tint"],
      ["cell", "nope", "fish", "x"],
    ]);
    const errors = validateGraph(graph, manifest()).filter((e) => e.path.startsWith("edges"));
    expect(errors.map((e) => `${e.port}: ${e.message}`)).toEqual([
      "tint: expects color but is connected to number",
      'nope: cell has no output "nope"',
    ]);
  });

  it("lets a fill take per-cell values", () => {
    const graph = graphOf({ cell: "cell", bg: "fill", hue: "hsl" }, [
      ["cell", "u", "hue", "h"],
      ["hue", "value", "bg", "fg"],
      ["cell", "x", "bg", "mask"],
    ]);
    expect(validateGraph(graph, manifest())).toEqual([]);
  });

  it("checks the per-frame inputs of particles and text", () => {
    const graph = graphOf({ cell: "cell", rain: "particles", note: "text" }, [
      ["cell", "v", "rain", "speed"],
      ["cell", "x", "note", "y"],
    ]);
    const errors = validateGraph(graph, manifest()).filter((e) => e.path.startsWith("edges"));
    expect(errors.map((e) => `${e.node}.${e.port}`)).toEqual(["rain.speed", "note.y"]);
  });
});
