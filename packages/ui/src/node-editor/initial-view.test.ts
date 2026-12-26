import { NODE_CATALOG, parseGraph } from "@oleh-wallpapers/engine";
import aquariumGraphJson from "@oleh-wallpapers/wallpapers/aquarium/graph.json";
import nodesGraphJson from "@oleh-wallpapers/wallpapers/templates/nodes/graph.json";
import sceneGraphJson from "@oleh-wallpapers/wallpapers/templates/scene/graph.json";
import { assert, expect, test } from "vitest";
import { isSinkNode } from "./graph-ops";
import { estimateHeight, type FrameBox, initialFrame, isInView, SUBSET_ZOOM } from "./initial-view";

const PADDING = { top: 72, right: 24, bottom: 24, left: 64 };
const SIZE = { width: 800, height: 600 };

function box(id: string, x: number, y: number, isOutput = false): FrameBox {
  return { id, isOutput, x, y, width: 184, height: 80 };
}

test("a graph that fits at the minimum zoom is framed whole", () => {
  expect(initialFrame([box("a", 0, 0), box("out", 600, 0, true)], SIZE, PADDING)).toBeNull();
});

test("a graph without an output is framed whole", () => {
  expect(initialFrame([box("a", 0, 0), box("b", 9000, 0)], SIZE, PADDING)).toBeNull();
});

test("a large graph keeps the output and the columns next to it", () => {
  const boxes = [
    box("far", 0, 0),
    box("near", 3600, 0),
    box("above", 3700, -5000),
    box("out", 4000, 0, true),
  ];
  expect(initialFrame(boxes, SIZE, PADDING)).toEqual(["near", "out"]);
});

test("the output is kept even when nothing else is close", () => {
  const boxes = [box("far", 0, 0), box("out", 9000, 0, true)];
  expect(initialFrame(boxes, SIZE, PADDING)).toEqual(["out"]);
});

test("a graph that only fits below the subset zoom frames its output when asked to", () => {
  const boxes = [box("far", 0, 0), box("out", 1800, 0, true)];
  expect(initialFrame(boxes, SIZE, PADDING)).toBeNull();
  expect(initialFrame(boxes, SIZE, PADDING, SUBSET_ZOOM)).toEqual(["out"]);
});

test("a container with no room is left alone", () => {
  expect(initialFrame([box("out", 0, 0, true)], { width: 50, height: 50 }, PADDING)).toBeNull();
});

function boxesOf(json: unknown): FrameBox[] {
  const graph = parseGraph(json);
  assert(graph.ok);
  return graph.value.nodes.map((node) => ({
    id: node.id,
    isOutput: isSinkNode(node.type),
    x: node.position.x,
    y: node.position.y,
    width: 184,
    height: estimateHeight(NODE_CATALOG[node.type]),
  }));
}

test.each([
  { width: 663, height: 307 },
  { width: 759, height: 241 },
])("the nodes template opens whole in a $width x $height stage", (size) => {
  expect(initialFrame(boxesOf(nodesGraphJson), size, PADDING)).toBeNull();
});

test("the aquarium opens on its scene node and the nodes next to it", () => {
  const subset = initialFrame(boxesOf(aquariumGraphJson), { width: 663, height: 241 }, PADDING);
  assert(subset);
  const graph = parseGraph(aquariumGraphJson);
  assert(graph.ok);
  const sceneId = graph.value.nodes.find((node) => node.type === "scene")?.id;
  expect(sceneId).toBeDefined();
  expect(subset).toContain(sceneId);
  expect(subset.length).toBeGreaterThan(1);
  expect(subset.length).toBeLessThan(graph.value.nodes.length);
});

const EDITOR_STAGE = { width: 840, height: 480 };

test("in the editor stage the aquarium opens on its scene node, not whole", () => {
  const graph = parseGraph(aquariumGraphJson);
  assert(graph.ok);
  const subset = initialFrame(boxesOf(aquariumGraphJson), EDITOR_STAGE, PADDING, SUBSET_ZOOM);
  assert(subset);
  expect(subset).toContain("scene");
  expect(subset.length).toBeGreaterThan(1);
  expect(subset.length).toBeLessThan(graph.value.nodes.length);
});

test("in the editor stage the scene template opens whole", () => {
  expect(initialFrame(boxesOf(sceneGraphJson), EDITOR_STAGE, PADDING, SUBSET_ZOOM)).toBeNull();
});

test("a box is in view only when it sits wholly inside the padded stage", () => {
  const node = { x: 300, y: 300, width: 184, height: 80 };
  const view = { x: 0, y: 0, zoom: 0.5 };
  expect(isInView(node, view, SIZE, PADDING)).toBe(true);
  expect(isInView(node, { ...view, x: -100 }, SIZE, PADDING)).toBe(false);
  expect(isInView(node, { ...view, y: -100 }, SIZE, PADDING)).toBe(false);
  expect(isInView(node, { ...view, x: 700 }, SIZE, PADDING)).toBe(false);
  expect(isInView(node, { ...view, y: 520 }, SIZE, PADDING)).toBe(false);
});
