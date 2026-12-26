import { assert, describe, expect, it } from "vitest";
import { type Manifest, parseManifest } from "../manifest/manifest";
import { validateGraph } from "./check-graph";
import { type Graph, parseGraph } from "./graph";
import { SPEC_EXAMPLE_GRAPH } from "./spec-example.fixture";

type Json = typeof SPEC_EXAMPLE_GRAPH;

function manifestWith(params: Record<string, unknown> = {}): Manifest {
  const result = parseManifest({
    apiVersion: 1,
    id: "demo",
    name: "Demo",
    version: "1.0.0",
    author: "Me",
    params,
  });
  assert(result.ok, "manifest must parse");
  return result.value;
}

const PARAMS = {
  speed: { type: "number", label: "Speed", min: 0, max: 1, default: 0 },
  tint: { type: "color", label: "Tint", default: "#ff0000" },
};

function build(edit: (graph: Json) => void): Graph {
  const json = structuredClone(SPEC_EXAMPLE_GRAPH);
  edit(json);
  const result = parseGraph(json);
  assert(result.ok, "the graph must parse");
  return result.value;
}

function link(graph: Json, from: [string, string], to: [string, string]) {
  graph.edges.push({ from: { node: from[0], port: from[1] }, to: { node: to[0], port: to[1] } });
}

function node(graph: Json, id: string, type: string, values?: Record<string, unknown>) {
  graph.nodes.push({ id, type, position: { x: 0, y: 0 }, ...(values ? { values } : {}) } as never);
}

describe("validateGraph", () => {
  it("accepts the example of the spec with a manifest without parameters", () => {
    expect(
      validateGraph(
        build(() => {}),
        manifestWith(),
      ),
    ).toEqual([]);
  });

  it("flags an output port that does not exist", () => {
    const graph = build((g) => link(g, ["cell", "z"], ["out", "bg"]));
    const [error, ...rest] = validateGraph(graph, manifestWith());
    expect(rest).toEqual([]);
    expect(error).toMatchObject({ node: "cell", port: "z", path: "edges.8.from.port" });
  });

  it("flags an input port that does not exist", () => {
    const graph = build((g) => link(g, ["cell", "x"], ["wave", "c"]));
    const [error, ...rest] = validateGraph(graph, manifestWith());
    expect(rest).toEqual([]);
    expect(error).toMatchObject({ node: "wave", port: "c", path: "edges.8.to.port" });
  });

  it("flags a connection between different port types", () => {
    const graph = build((g) => link(g, ["cell", "x"], ["out", "bg"]));
    const [error, ...rest] = validateGraph(graph, manifestWith());
    expect(rest).toEqual([]);
    expect(error).toMatchObject({ node: "out", port: "bg" });
    expect(error?.message).toBe("expects color but is connected to number");
  });

  it("flags char into number, color into number and char into color", () => {
    const graph = build((g) => {
      node(g, "q", "add");
      link(g, ["ramp", "value"], ["q", "a"]);
      link(g, ["tint", "value"], ["q", "b"]);
      link(g, ["ramp", "value"], ["out", "bg"]);
    });
    expect(validateGraph(graph, manifestWith()).map((e) => e.message)).toEqual([
      "expects number but is connected to char",
      "expects number but is connected to color",
      "expects color but is connected to char",
    ]);
  });

  it("flags a second connection on the same input", () => {
    const graph = build((g) => link(g, ["cell", "v"], ["wave", "a"]));
    const [error, ...rest] = validateGraph(graph, manifestWith());
    expect(rest).toEqual([]);
    expect(error).toMatchObject({ node: "wave", port: "a", path: "edges.8.to.port" });
    expect(error?.message).toContain("only one");
  });

  it("lets one output feed many inputs", () => {
    const graph = build((g) => {
      link(g, ["cell", "u"], ["level", "x"]);
      g.edges.splice(3, 1);
      link(g, ["cell", "u"], ["sin", "x"]);
      g.edges.splice(2, 1);
    });
    expect(validateGraph(graph, manifestWith())).toEqual([]);
  });

  it("flags a cycle", () => {
    const graph = build((g) => {
      node(g, "p", "add");
      node(g, "q", "add");
      link(g, ["p", "value"], ["q", "a"]);
      link(g, ["q", "value"], ["p", "a"]);
    });
    const [error, ...rest] = validateGraph(graph, manifestWith());
    expect(rest).toEqual([]);
    expect(error).toMatchObject({ node: "p", port: "a", path: "edges.9" });
    expect(error?.message).toContain("cycle");
  });

  it("flags a node connected to itself", () => {
    const graph = build((g) => {
      node(g, "p", "add");
      link(g, ["p", "value"], ["p", "b"]);
    });
    const errors = validateGraph(graph, manifestWith());
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ node: "p", port: "b" });
  });

  it("flags a graph without an output", () => {
    const graph = build((g) => {
      g.nodes.pop();
      g.edges.splice(-2, 2);
    });
    expect(validateGraph(graph, manifestWith())).toEqual([
      { node: null, port: null, path: "nodes", message: "needs one output node" },
    ]);
  });

  it("flags more than one output", () => {
    const graph = build((g) => node(g, "again", "output"));
    const [error, ...rest] = validateGraph(graph, manifestWith());
    expect(rest).toEqual([]);
    expect(error).toMatchObject({ node: "again", path: "nodes.8" });
  });

  it("validates loose nodes too", () => {
    const graph = build((g) => {
      node(g, "loose", "param");
      node(g, "other", "add");
      link(g, ["loose", "value"], ["other", "a"]);
    });
    const errors = validateGraph(graph, manifestWith());
    expect(errors.map((e) => e.node)).toEqual(["loose"]);
  });

  it("flags a param without a name", () => {
    const graph = build((g) => node(g, "p", "param"));
    const [error, ...rest] = validateGraph(graph, manifestWith(PARAMS));
    expect(rest).toEqual([]);
    expect(error).toMatchObject({ node: "p", port: null, path: "nodes.8.values.name" });
  });

  it("flags a param that is not in the manifest", () => {
    const graph = build((g) => node(g, "p", "param", { name: "ghost" }));
    const [error, ...rest] = validateGraph(graph, manifestWith(PARAMS));
    expect(rest).toEqual([]);
    expect(error?.message).toContain('"ghost"');
  });

  it("does not take inherited names as parameters", () => {
    const graph = build((g) => node(g, "p", "param", { name: "constructor" }));
    expect(validateGraph(graph, manifestWith(PARAMS))).toHaveLength(1);
  });

  it("types a param port through the manifest", () => {
    const wired = build((g) => {
      node(g, "p", "param", { name: "tint" });
      node(g, "s", "param", { name: "speed" });
      link(g, ["p", "value"], ["out", "bg"]);
      link(g, ["s", "value"], ["wave", "a"]);
      g.edges.splice(0, 1);
    });
    expect(validateGraph(wired, manifestWith(PARAMS))).toEqual([]);

    const wrong = build((g) => {
      node(g, "p", "param", { name: "tint" });
      link(g, ["p", "value"], ["sin", "x"]);
      g.edges.splice(2, 1);
    });
    const [error] = validateGraph(wrong, manifestWith(PARAMS));
    expect(error?.message).toBe("expects number but is connected to color");
  });

  it("reports only the missing parameter when a param feeds something", () => {
    const graph = build((g) => {
      node(g, "p", "param", { name: "ghost" });
      link(g, ["p", "value"], ["out", "bg"]);
    });
    expect(validateGraph(graph, manifestWith())).toHaveLength(1);
  });

  it("orders mixed errors by node index and then edge index", () => {
    const graph = build((g) => {
      node(g, "bad", "param");
      node(g, "again", "output");
      link(g, ["cell", "nope"], ["wave", "a"]);
      node(g, "late", "param");
      link(g, ["cell", "x"], ["late", "zzz"]);
    });
    const paths = validateGraph(graph, manifestWith()).map((e) => e.path);
    expect(paths).toEqual([
      "nodes.8.values.name",
      "nodes.9",
      "nodes.10.values.name",
      "edges.8.from.port",
      "edges.8.to.port",
      "edges.9.to.port",
    ]);
  });

  it("puts the missing output first and a cycle among the edges in order", () => {
    const graph = build((g) => {
      g.nodes.pop();
      g.edges.splice(-2, 2);
      node(g, "p", "add");
      node(g, "q", "add");
      link(g, ["p", "value"], ["q", "a"]);
      link(g, ["cell", "nope"], ["q", "b"]);
      link(g, ["q", "value"], ["p", "a"]);
    });
    const errors = validateGraph(graph, manifestWith());
    expect(errors.map((e) => e.path)).toEqual(["nodes", "edges.6", "edges.7.from.port"]);
  });

  it("lists node errors before edge errors, in graph order, at most 50", () => {
    const graph = build((g) => {
      for (let i = 0; i < 30; i++) node(g, `p${i}`, "param");
      for (let i = 0; i < 30; i++) link(g, ["cell", "nope"], ["wave", "a"]);
    });
    const errors = validateGraph(graph, manifestWith());
    expect(errors).toHaveLength(50);
    expect(errors.slice(0, 30).map((e) => e.node)).toEqual(
      Array.from({ length: 30 }, (_, i) => `p${i}`),
    );
    expect(errors[30]?.path).toBe("edges.8.from.port");
  });
});
