import { compileGraph, type Graph } from "@oleh-wallpapers/engine";
import { assert, expect, it } from "vitest";
import { createGroup } from "./group-ops";
import { graphOf, manifestOf } from "./test-support";

const manifest = manifestOf();

const importModule = new Function("url", "return import(url)") as (url: string) => Promise<unknown>;

type Main = (cell: unknown, ctx: unknown) => unknown;

async function mainOf(graph: Graph): Promise<Main> {
  const compiled = compileGraph(graph, manifest);
  assert(compiled.ok, JSON.stringify(compiled));
  const url = URL.createObjectURL(new Blob([compiled.value], { type: "text/javascript" }));
  try {
    const exports = await importModule(url);
    assert(typeof exports === "object" && exports !== null && "main" in exports);
    return exports.main as Main;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function render(main: Main): unknown[] {
  const context = { time: 1.25, dt: 0.03, frame: 7, cols: 20, rows: 10, aspect: 0.5, params: {} };
  const cells: unknown[] = [];
  for (let y = 0; y < 10; y++) {
    for (let x = 0; x < 20; x++) {
      const cell = { x, y, u: x / 19, v: y / 9, index: y * 20 + x };
      cells.push(main(cell, context));
    }
  }
  return cells;
}

const WAVE = graphOf({
  graphVersion: 2,
  nodes: [
    { id: "cell", type: "cell", position: { x: 0, y: 0 } },
    { id: "shift", type: "add", position: { x: 200, y: 0 }, values: { b: 0.3 } },
    { id: "scale", type: "multiply", position: { x: 400, y: 0 }, values: { b: 9 } },
    { id: "swing", type: "sin", position: { x: 600, y: 0 } },
    { id: "level", type: "remap", position: { x: 800, y: 0 }, values: { inMin: -1, inMax: 1 } },
    { id: "ramp", type: "ramp", position: { x: 1000, y: 0 } },
    { id: "out", type: "output", position: { x: 1200, y: 0 } },
  ],
  edges: [
    { from: { node: "cell", port: "u" }, to: { node: "shift", port: "a" } },
    { from: { node: "shift", port: "value" }, to: { node: "scale", port: "a" } },
    { from: { node: "scale", port: "value" }, to: { node: "swing", port: "x" } },
    { from: { node: "swing", port: "value" }, to: { node: "level", port: "x" } },
    { from: { node: "level", port: "value" }, to: { node: "ramp", port: "t" } },
    { from: { node: "ramp", port: "value" }, to: { node: "out", port: "char" } },
  ],
});

it("renders the same cells after grouping nodes that are not next to each other", async () => {
  const result = createGroup(WAVE, new Set(["shift", "swing", "ramp"]), manifest);
  assert(result.ok, result.ok ? "" : result.reason);
  expect(result.graph.groups).toHaveLength(1);
  const before = render(await mainOf(WAVE));
  const after = render(await mainOf(result.graph));
  expect(after).toEqual(before);
  expect(new Set(before.map((cell) => JSON.stringify(cell))).size).toBeGreaterThan(3);
});
