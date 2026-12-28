import { type Graph, type Manifest, parseGraph, parseManifest } from "@oleh-wallpapers/engine";
import { expect, test } from "vitest";
import {
  addNode,
  canConnect,
  compatibleSources,
  connect,
  moveNodes,
  nextNodeId,
  removeEdges,
  removeNodes,
  setValue,
} from "./graph-ops";
import { SPEC_EXAMPLE_GRAPH } from "./sample-graphs";

function graphOf(json: unknown): Graph {
  const result = parseGraph(json);
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
}

function manifestOf(params: Record<string, unknown>): Manifest {
  const result = parseManifest({
    apiVersion: 1,
    id: "test-wallpaper",
    name: "Test",
    version: "1.0.0",
    author: "Tester",
    params,
  });
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
}

const manifest = manifestOf({
  speed: { type: "number", label: "Speed", min: 0, max: 1, default: 0.5 },
  tint: { type: "color", label: "Tint", default: "#ff0000" },
});
const example = graphOf(SPEC_EXAMPLE_GRAPH);
const ID = /^[A-Za-z0-9_-]{1,32}$/;

test("new ids are unique and follow the spec pattern", () => {
  let graph = example;
  const ids = new Set(graph.nodes.map((node) => node.id));
  for (let n = 0; n < 5; n++) {
    graph = addNode(graph, "sin", { x: 0, y: 0 });
    const added = graph.nodes.at(-1)?.id ?? "";
    expect(added).toMatch(ID);
    expect(ids.has(added as never)).toBe(false);
    ids.add(added as never);
  }
  expect(nextNodeId(example, "cell")).toBe("cell-2");
});

test("new travel and pingpong nodes carry a visible travel distance", () => {
  for (const type of ["travel", "pingpong"] as const) {
    const added = addNode(example, type, { x: 0, y: 0 }).nodes.at(-1);
    expect(added?.values).toEqual({ to: 20 });
  }
});

test("other new nodes start bare and explicit values win", () => {
  expect(addNode(example, "wave", { x: 0, y: 0 }).nodes.at(-1)?.values).toBeUndefined();
  const custom = addNode(example, "pingpong", { x: 0, y: 0 }, { values: { to: 5 } });
  expect(custom.nodes.at(-1)?.values).toEqual({ to: 5 });
});

test("a loaded pingpong without values keeps the catalog default", () => {
  const parsed = parseGraph({
    graphVersion: 2,
    nodes: [{ id: "swim", type: "pingpong", position: { x: 0, y: 0 } }],
    edges: [],
  });
  expect(parsed.ok).toBe(true);
  if (parsed.ok) expect(parsed.value.nodes[0]?.values).toBeUndefined();
});

test("connecting into a wired input replaces the old link", () => {
  const next = connect(
    example,
    { node: "cell" as never, port: "v" },
    { node: "wave" as never, port: "a" },
  );
  const into = next.edges.filter((edge) => edge.to.node === "wave" && edge.to.port === "a");
  expect(into).toEqual([{ from: { node: "cell", port: "v" }, to: { node: "wave", port: "a" } }]);
  expect(next.edges).toHaveLength(example.edges.length);
});

test("types must match and a node cannot feed itself", () => {
  const ref = (node: string, port: string) => ({ node: node as never, port });
  expect(canConnect(example, manifest, ref("cell", "u"), ref("wave", "a"))).toBe(true);
  expect(canConnect(example, manifest, ref("cell", "u"), ref("out", "fg"))).toBe(false);
  expect(canConnect(example, manifest, ref("tint", "value"), ref("out", "fg"))).toBe(true);
  expect(canConnect(example, manifest, ref("wave", "value"), ref("wave", "a"))).toBe(false);
});

test("a param node takes the type of the parameter it names", () => {
  const graph = graphOf({
    graphVersion: 1,
    nodes: [
      { id: "p", type: "param", position: { x: 0, y: 0 }, values: { name: "tint" } },
      { id: "m", type: "mixColor", position: { x: 0, y: 0 } },
    ],
    edges: [],
  });
  const target = graph.nodes[1];
  if (!target) throw new Error("missing node");
  expect(compatibleSources(graph, manifest, target, "a").map((s) => s.label)).toEqual([
    "p · Value",
  ]);
  expect(compatibleSources(graph, manifest, target, "t").map((s) => s.label)).toEqual([]);
});

test("removing nodes drops their edges and never the output", () => {
  const without = removeNodes(example, new Set(["sin", "out"]));
  expect(without.nodes.map((node) => node.id)).not.toContain("sin");
  expect(without.nodes.map((node) => node.id)).toContain("out");
  expect(without.edges.some((edge) => edge.from.node === "sin" || edge.to.node === "sin")).toBe(
    false,
  );
  expect(removeNodes(example, new Set(["out"]))).toBe(example);
});

test("removing an edge keeps the others", () => {
  const first = example.edges[0];
  if (!first) throw new Error("missing edge");
  expect(removeEdges(example, [first]).edges).toHaveLength(example.edges.length - 1);
});

test("setting and clearing a value", () => {
  const set = setValue(example, "wave" as never, "a", 3);
  expect(set.nodes.find((node) => node.id === "wave")?.values).toEqual({ a: 3 });
  const cleared = setValue(set, "wave" as never, "a", undefined);
  expect(cleared.nodes.find((node) => node.id === "wave")).not.toHaveProperty("values");
  expect(example.nodes.find((node) => node.id === "wave")).not.toHaveProperty("values");
});

test("moving nodes changes only their position", () => {
  const moved = moveNodes(example, new Map([["sin", { x: 5, y: 6 }]]));
  expect(moved.nodes.find((node) => node.id === "sin")?.position).toEqual({ x: 5, y: 6 });
  expect(moved.nodes.find((node) => node.id === "wave")).toBe(
    example.nodes.find((node) => node.id === "wave"),
  );
});
