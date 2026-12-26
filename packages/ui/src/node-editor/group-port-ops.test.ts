import { compileGraph, type GroupId, validateGraph } from "@oleh-wallpapers/engine";
import { expect, it } from "vitest";
import { createGroup } from "./group-ops";
import {
  checkGroupName,
  checkPortName,
  removeGroupPort,
  renameGroup,
  renameGroupPort,
  setGroupInputDefault,
} from "./group-port-ops";
import { FISH_SCENE_GRAPH } from "./sample-graphs";
import { graphOf, manifestOf } from "./test-support";

const manifest = manifestOf();
const FLAT = graphOf(FISH_SCENE_GRAPH);
const id = "group" as GroupId;

const GROUPED = (() => {
  const result = createGroup(FLAT, new Set(["swim", "bob", "body"]), manifest);
  if (!result.ok) throw new Error(result.reason);
  return result.graph;
})();

const group = (graph: typeof GROUPED) => {
  const found = graph.groups?.[0];
  if (!found) throw new Error("no group");
  return found;
};

function edgeLines(edges: typeof GROUPED.edges): string[] {
  return edges.map((e) => `${e.from.node}.${e.from.port}>${e.to.node}.${e.to.port}`);
}

it("renames an input everywhere the group is wired and keeps the code identical", () => {
  const renamed = renameGroupPort(GROUPED, id, "inputs", 0, "swimPeriod");
  expect(group(renamed).inputs[0]?.name).toBe("swimPeriod");
  expect(edgeLines(renamed.edges)).toContain("speed.value>group.swimPeriod");
  expect(edgeLines(group(renamed).edges)).toContain("groupInput.swimPeriod>swim.period");
  expect(validateGraph(renamed, manifest)).toEqual([]);
  const before = compileGraph(GROUPED, manifest);
  const after = compileGraph(renamed, manifest);
  expect(before.ok && after.ok && before.value === after.value).toBe(true);
});

it("renames an output and the links that leave the group", () => {
  const renamed = renameGroupPort(GROUPED, id, "outputs", 1, "fish");
  expect(edgeLines(renamed.edges)).toContain("group.fish>scene.layer2");
  expect(edgeLines(group(renamed).edges)).toContain("body.layer>groupOutput.fish");
  expect(validateGraph(renamed, manifest)).toEqual([]);
});

it("moves the value an instance stored for a renamed input", () => {
  const withValue = {
    ...GROUPED,
    nodes: GROUPED.nodes.map((node) =>
      node.id === "group" ? { ...node, values: { group: "group", period: 7 } } : node,
    ),
  };
  const renamed = renameGroupPort(withValue, id, "inputs", 0, "length");
  expect(renamed.nodes.find((node) => node.id === "group")?.values).toEqual({
    group: "group",
    length: 7,
  });
});

it("removes an input with the links and stored values that used it", () => {
  const removed = removeGroupPort(GROUPED, id, "inputs", 0);
  expect(group(removed).inputs).toEqual([]);
  expect(edgeLines(removed.edges).some((line) => line.includes("group.period"))).toBe(false);
  expect(edgeLines(group(removed).edges).some((line) => line.startsWith("groupInput."))).toBe(
    false,
  );
  expect(validateGraph(removed, manifest)).toEqual([]);
});

it("removes an output with the links that left through it", () => {
  const removed = removeGroupPort(GROUPED, id, "outputs", 0);
  expect(group(removed).outputs.map((out) => out.name)).toEqual(["layer"]);
  expect(edgeLines(removed.edges)).not.toContain("group.back>snow.speed");
});

it("sets and clears the default of an input", () => {
  const set = setGroupInputDefault(GROUPED, id, 0, 12);
  expect(group(set).inputs[0]).toEqual({ name: "period", type: "number", default: 12 });
  expect(group(setGroupInputDefault(set, id, 0, undefined)).inputs[0]).toEqual({
    name: "period",
    type: "number",
  });
});

it("renames the group", () => {
  expect(group(renameGroup(GROUPED, id, "Fish")).name).toBe("Fish");
});

it("explains why a port name or group name is refused", () => {
  const g = group(GROUPED);
  expect(checkPortName(g, "inputs", 0, "period")).toBeNull();
  expect(checkPortName(g, "inputs", 0, "")).toMatch(/letter first/);
  expect(checkPortName(g, "inputs", 0, "1up")).toMatch(/letter first/);
  expect(checkPortName(g, "inputs", 0, "group")).toMatch(/reserved/);
  expect(checkPortName(g, "outputs", 0, "group")).toBeNull();
  expect(checkPortName(g, "outputs", 0, "layer")).toMatch(/already used/);
  expect(checkPortName(g, "outputs", 1, "back")).toMatch(/already used/);
  expect(checkGroupName("  ")).toMatch(/name/);
  expect(checkGroupName("x".repeat(41))).toMatch(/at most 40/);
  expect(checkGroupName("Fish")).toBeNull();
});
