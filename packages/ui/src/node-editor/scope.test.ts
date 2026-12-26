import type { GraphError, GraphNode, GroupId, NodeId } from "@oleh-wallpapers/engine";
import { expect, it } from "vitest";
import { createGroup } from "./group-ops";
import { FISH_SCENE_GRAPH } from "./sample-graphs";
import { applyScope, scopeErrors, scopeOf, usableGroups, validPath } from "./scope";
import { graphOf, manifestOf } from "./test-support";

function fishGroup() {
  const result = createGroup(
    graphOf(FISH_SCENE_GRAPH),
    new Set(["swim", "bob", "body"]),
    manifestOf(),
  );
  if (!result.ok) throw new Error(result.reason);
  return result.graph;
}

const g = (id: string) => id as GroupId;
const n = (id: string) => id as NodeId;
const item = (group: string, via: string) => ({ group: g(group), via: n(via) });
const use = (id: string, group: string): GraphNode => ({
  id: n(id),
  type: "group",
  position: { x: 0, y: 0 },
  values: { group },
});

function error(extra: Partial<GraphError>): GraphError {
  return { node: n("x"), port: null, path: "p", message: "m", ...extra };
}

it("shows the nodes of the group and writes edits back into its definition", () => {
  const graph = fishGroup();
  const path = [item("group", "group")];
  const scope = scopeOf(graph, path);
  expect(scope.owner?.id).toBe("group");
  expect(scope.nodes.map((node) => node.type)).toContain("groupInput");
  const edited = applyScope(graph, path, {
    ...scope,
    nodes: scope.nodes.map((node) =>
      node.id === "swim" ? { ...node, position: { x: 1, y: 2 } } : node,
    ),
  });
  expect(edited.nodes).toBe(graph.nodes);
  expect(edited.groups?.[0]?.nodes.find((node) => node.id === "swim")?.position).toEqual({
    x: 1,
    y: 2,
  });
  expect(edited).not.toHaveProperty("owner");
});

it("writes edits of the top level back with the groups it carries", () => {
  const graph = fishGroup();
  const edited = applyScope(graph, [], { ...graph, nodes: graph.nodes.slice(1) });
  expect(edited.groups).toBe(graph.groups);
  expect(edited.nodes).toHaveLength(graph.nodes.length - 1);
});

it("drops the part of a path whose group is gone", () => {
  const graph = fishGroup();
  expect(validPath(graph, [item("group", "group"), item("ghost", "x")])).toEqual([
    item("group", "group"),
  ]);
});

it("routes errors to the node they name, or to the group node above", () => {
  const inside = error({ node: n("body"), groups: [g("fish")], instances: [n("use")] });
  const deeper = error({
    node: n("eye"),
    groups: [g("fish"), g("part")],
    instances: [n("use"), n("socket")],
  });
  const loose = error({ node: n("body"), groups: [g("fish")] });
  const top = error({ node: n("use"), port: "row" });
  const all = [inside, deeper, loose, top];

  const root = scopeErrors(all, [], [use("use", "fish")]).map((e) => [e.node, e.message]);
  expect(root).toEqual([
    ["use", "m"],
    ["use", "3 errors inside this group"],
  ]);

  const inFish = scopeErrors(all, [item("fish", "use")], [use("socket", "part")]);
  expect(inFish.map((e) => [e.node, e.message])).toEqual([
    ["body", "m"],
    ["body", "m"],
    ["socket", "1 error inside this group"],
  ]);
  expect(inFish.every((e) => e.groups === undefined)).toBe(true);

  const inPart = scopeErrors(all, [item("fish", "use"), item("part", "socket")], []);
  expect(inPart.map((e) => [e.node, e.message])).toEqual([["eye", "m"]]);
});

it("counts errors of an unused group under the instance that is reached from it", () => {
  const unused = error({
    node: n("eye"),
    groups: [g("fish"), g("part")],
    instances: [n("socket")],
  });
  expect(scopeErrors([unused], [], [])).toEqual([]);
  const viaFish = scopeErrors([unused], [item("fish", "use")], []);
  expect(viaFish.map((e) => e.node)).toEqual([n("socket")]);
});

it("does not offer a group that would contain the one being edited", () => {
  const graph = fishGroup();
  expect(usableGroups(graph, undefined).map((group) => group.id)).toEqual(["group"]);
  expect(usableGroups(graph, g("group"))).toEqual([]);
});

it("shows the error of a definition on every use of the group, whatever the chain", () => {
  const staticError = error({
    node: n("body"),
    port: "sprite",
    message: "missing sprite",
    groups: [g("fish")],
  });
  const nodes = [use("f1", "fish"), use("f2", "fish"), use("other", "part")];
  const root = scopeErrors([staticError], [], nodes);
  expect(root.map((e) => [e.node, e.message])).toEqual([
    ["f1", "1 error inside this group"],
    ["f2", "1 error inside this group"],
  ]);
  const inside = scopeErrors([staticError], [item("fish", "f2")], []);
  expect(inside.map((e) => [e.node, e.port, e.message])).toEqual([
    ["body", "sprite", "missing sprite"],
  ]);
});

it("keeps the rate error of one use of a group out of the other use", () => {
  const rate = error({
    node: n("body"),
    port: "x",
    message: "depends on the cell",
    groups: [g("fish")],
    instances: [n("f1")],
  });
  const nodes = [use("f1", "fish"), use("f2", "fish")];
  expect(scopeErrors([rate], [], nodes).map((e) => e.node)).toEqual([n("f1")]);
  expect(scopeErrors([rate], [item("fish", "f1")], []).map((e) => e.node)).toEqual([n("body")]);
  expect(scopeErrors([rate], [item("fish", "f2")], [])).toEqual([]);
});
