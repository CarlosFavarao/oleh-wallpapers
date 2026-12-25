import { statSync } from "node:fs";
import { join } from "node:path";
import { type Graph, parseGraph, parseManifest } from "@oleh-wallpapers/engine";
import { assert, describe, expect, test } from "vitest";
import { readJson, SRC } from "./graph-test-helpers";

const FOLDER = join(SRC, "aquarium");

function loadGraph(): Graph {
  const parsed = parseGraph(readJson(join(FOLDER, "graph.json")));
  assert(parsed.ok, "graph.json must parse");
  return parsed.value;
}

const graph = loadGraph();
const spriteNodes = graph.nodes.filter((node) => node.type === "sprite");

describe("aquarium", () => {
  test("declares speed and water among at most four params, each read by a param node", () => {
    const manifest = parseManifest(readJson(join(FOLDER, "manifest.json")));
    assert(manifest.ok, "manifest.json must parse");
    const declared = Object.keys(manifest.value.params);
    expect(declared.length).toBeLessThanOrEqual(4);
    expect(manifest.value.params.speed?.type).toBe("number");
    expect(manifest.value.params.water?.type).toBe("color");
    const read = graph.nodes
      .filter((node) => node.type === "param")
      .map((node) => node.values?.name);
    expect(new Set(read)).toEqual(new Set(declared));
  });

  test("has at least three fish of different sizes and one swimming left", () => {
    const fishWidths = spriteNodes
      .filter((node) => /^(big|mid|small|tiny)Body$/.test(node.id))
      .map((node) =>
        Math.max(
          ...String(node.values?.art)
            .split("\n")
            .map((l) => [...l].length),
        ),
      );
    expect(new Set(fishWidths).size).toBeGreaterThanOrEqual(3);
    expect(spriteNodes.some((node) => node.values?.flip === 1)).toBe(true);
  });

  test("wraps fish around the screen with mod", () => {
    const wraps = graph.nodes.filter((node) => node.type === "mod");
    expect(wraps.length).toBeGreaterThanOrEqual(3);
  });

  test("sways the seaweed from cell.y and time", () => {
    const swayArgs = graph.edges.filter(
      (edge) =>
        edge.to.node.endsWith("Along") && edge.from.node === "cell" && edge.from.port === "y",
    );
    expect(swayArgs.length).toBeGreaterThanOrEqual(2);
  });

  test("stays far below the 256 KB graph limit", () => {
    expect(statSync(join(FOLDER, "graph.json")).size).toBeLessThan(128 * 1024);
  });
});
