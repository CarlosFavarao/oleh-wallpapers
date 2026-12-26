import { compileGraph, type Graph, type GroupId, validateGraph } from "@oleh-wallpapers/engine";
import sceneTemplateJson from "@oleh-wallpapers/wallpapers/templates/scene/graph.json";
import { expect, it } from "vitest";
import { specOf } from "./graph-ops";
import { createGroup } from "./group-ops";
import { estimateHeight } from "./initial-view";
import { FISH_SCENE_GRAPH, SPEC_EXAMPLE_GRAPH } from "./sample-graphs";
import { graphOf, manifestOf } from "./test-support";

const manifest = manifestOf();

const SCENE = graphOf(FISH_SCENE_GRAPH);

function grouped(ids: string[]): Graph {
  const result = createGroup(SCENE, new Set(ids), manifest);
  if (!result.ok) throw new Error(result.reason);
  return result.graph;
}

it("turns the links that cross the selection into group ports with derived names", () => {
  const graph = grouped(["swim", "bob", "body"]);
  const [group] = graph.groups ?? [];
  expect(group?.inputs).toEqual([{ name: "period", type: "number" }]);
  expect(group?.outputs).toEqual([
    { name: "back", type: "number" },
    { name: "layer", type: "layer" },
  ]);
  expect(group?.nodes.map((node) => node.type)).toEqual([
    "groupInput",
    "pingpong",
    "wave",
    "spriteLayer",
    "groupOutput",
  ]);
  expect(graph.nodes.map((node) => node.id)).toEqual([
    "speed",
    "group",
    "snow",
    "backdrop",
    "scene",
  ]);
  const edges = graph.edges.map(
    (edge) => `${edge.from.node}.${edge.from.port}>${edge.to.node}.${edge.to.port}`,
  );
  expect(new Set(edges)).toEqual(
    new Set([
      "backdrop.layer>scene.layer1",
      "snow.layer>scene.layer3",
      "speed.value>group.period",
      "group.layer>scene.layer2",
      "group.back>snow.speed",
    ]),
  );
  expect(edges).toHaveLength(5);
});

it("produces a graph without validation errors that compiles to the same code", () => {
  const before = compileGraph(SCENE, manifest);
  const graph = grouped(["swim", "bob", "body"]);
  expect(validateGraph(graph, manifest)).toEqual([]);
  const after = compileGraph(graph, manifest);
  expect(before.ok && after.ok).toBe(true);
  if (before.ok && after.ok) expect(after.value).toBe(before.value);
});

it("places the group node where it overlaps no node left outside the group", () => {
  const template = graphOf(sceneTemplateJson);
  const cases: [Graph, string[]][] = [
    [SCENE, ["swim", "body"]],
    [SCENE, ["body", "snow"]],
    [SCENE, ["swim", "bob", "body"]],
    [template, ["swim", "fish"]],
    [template, ["bubbles", "swim"]],
    [template, ["fish", "water"]],
  ];
  for (const [source, ids] of cases) {
    const result = createGroup(source, new Set(ids), manifest);
    if (!result.ok) throw new Error(result.reason);
    const graph = result.graph;
    const boxes = graph.nodes.map((node) => ({
      id: node.id as string,
      x: node.position.x,
      y: node.position.y,
      width: 184,
      height: estimateHeight(specOf(node, graph)),
    }));
    for (const a of boxes) {
      for (const b of boxes) {
        if (a.id !== "group" || b.id === "group") continue;
        const apart =
          a.x + a.width <= b.x ||
          b.x + b.width <= a.x ||
          a.y + a.height <= b.y ||
          b.y + b.height <= a.y;
        expect(apart, `${a.id} overlaps ${b.id} grouping ${ids.join(",")}`).toBe(true);
      }
    }
  }
});

it("shares one group input between links from the same source and keeps names unique", () => {
  const graph = grouped(["swim", "body"]);
  const [group] = graph.groups ?? [];
  expect(group?.inputs.map((input) => input.name)).toEqual(["period", "y"]);
  const twoSources = graphOf({
    graphVersion: 2,
    nodes: [
      { id: "a", type: "number", position: { x: 0, y: 0 } },
      { id: "b", type: "number", position: { x: 0, y: 100 } },
      { id: "sum", type: "add", position: { x: 200, y: 0 } },
      { id: "twice", type: "multiply", position: { x: 400, y: 0 } },
      { id: "out", type: "scene", position: { x: 600, y: 0 } },
      { id: "fill", type: "fill", position: { x: 600, y: 100 } },
    ],
    edges: [
      { from: { node: "a", port: "value" }, to: { node: "sum", port: "a" } },
      { from: { node: "a", port: "value" }, to: { node: "twice", port: "a" } },
      { from: { node: "b", port: "value" }, to: { node: "sum", port: "b" } },
      { from: { node: "sum", port: "value" }, to: { node: "twice", port: "b" } },
      { from: { node: "twice", port: "value" }, to: { node: "fill", port: "mask" } },
      { from: { node: "fill", port: "layer" }, to: { node: "out", port: "layer1" } },
    ],
  });
  const result = createGroup(twoSources, new Set(["sum", "twice"]), manifest);
  if (!result.ok) throw new Error(result.reason);
  expect(result.graph.groups?.[0]?.inputs.map((input) => input.name)).toEqual(["a", "b"]);
  expect(result.graph.groups?.[0]?.inputs).toHaveLength(2);
});

it("numbers the group and its node when others exist", () => {
  const once = grouped(["swim", "body"]);
  const second = createGroup(once, new Set(["speed", "snow"]), manifest);
  if (!second.ok) throw new Error(second.reason);
  expect(second.graph.groups?.map((group) => [group.id, group.name])).toEqual([
    ["group", "Group"],
    ["group-2", "Group 2"],
  ]);
  expect(second.nodeId).toBe("group-2");
});

it("refuses selections that cannot become a group and says why", () => {
  const refuse = (ids: string[]) => {
    const result = createGroup(SCENE, new Set(ids), manifest);
    return result.ok ? null : result.reason;
  };
  expect(refuse(["swim"])).toMatch(/at least two/);
  expect(refuse(["swim", "scene"])).toMatch(/Scene cannot go into a group/);
  const loose = graphOf({
    graphVersion: 2,
    nodes: [
      { id: "a", type: "number", position: { x: 0, y: 0 } },
      { id: "b", type: "number", position: { x: 0, y: 100 } },
      { id: "scene", type: "scene", position: { x: 300, y: 0 } },
    ],
    edges: [],
  });
  const result = createGroup(loose, new Set(["a", "b"]), manifest);
  expect(result.ok ? null : result.reason).toMatch(/needs an output/);
});

it("refuses to group in a graph of version 1 and says why", () => {
  const result = createGroup(graphOf(SPEC_EXAMPLE_GRAPH), new Set(["sin", "level"]), manifest);
  expect(result.ok ? null : result.reason).toMatch(/version 1/);
});

it("refuses the 33rd group", () => {
  const [first] = grouped(["swim", "body"]).groups ?? [];
  if (!first) throw new Error("no group");
  const full = {
    ...SCENE,
    groups: Array.from({ length: 32 }, (_, index) => ({ ...first, id: `g${index}` as GroupId })),
  };
  const result = createGroup(full, new Set(["swim", "body"]), manifest);
  expect(result.ok ? null : result.reason).toMatch(/at most 32 groups/);
});

function chainOfRoots() {
  const steps = [1, 2, 3, 4, 5].map((n) => ({
    id: `s${n}`,
    type: "sqrt",
    position: { x: n * 200, y: 0 },
  }));
  return graphOf({
    graphVersion: 2,
    nodes: [
      { id: "a", type: "number", position: { x: 0, y: 0 } },
      ...steps,
      { id: "fill", type: "fill", position: { x: 1200, y: 0 } },
      { id: "scene", type: "scene", position: { x: 1400, y: 0 } },
    ],
    edges: [
      { from: { node: "a", port: "value" }, to: { node: "s1", port: "x" } },
      ...[1, 2, 3, 4].map((n) => ({
        from: { node: `s${n}`, port: "value" },
        to: { node: `s${n + 1}`, port: "x" },
      })),
      { from: { node: "s5", port: "value" }, to: { node: "fill", port: "mask" } },
      { from: { node: "fill", port: "layer" }, to: { node: "scene", port: "layer1" } },
    ],
  });
}

it("allows four levels of groups and refuses the fifth", () => {
  let graph = chainOfRoots();
  const first = createGroup(graph, new Set(["a", "s1"]), manifest);
  if (!first.ok) throw new Error(first.reason);
  graph = first.graph;
  let previous = first.nodeId as string;
  for (const step of ["s2", "s3", "s4"]) {
    const next = createGroup(graph, new Set([previous, step]), manifest);
    if (!next.ok) throw new Error(next.reason);
    graph = next.graph;
    previous = next.nodeId;
  }
  expect(graph.groups).toHaveLength(4);
  expect(validateGraph(graph, manifest)).toEqual([]);
  const fifth = createGroup(graph, new Set([previous, "s5"]), manifest);
  expect(fifth.ok ? null : fifth.reason).toMatch(/at most 4 levels/);
});
