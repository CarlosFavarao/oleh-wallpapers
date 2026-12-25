import { join, relative } from "node:path";
import { parseGraph } from "@oleh-wallpapers/engine";
import { assert, describe, expect, test } from "vitest";
import {
  graphFolders,
  nodeRectangles,
  overlappingPairs,
  readJson,
  SRC,
} from "./graph-test-helpers";

describe.each(graphFolders().map((folder) => relative(SRC, folder).replaceAll("\\", "/")))(
  "%s layout",
  (name) => {
    const parsed = parseGraph(readJson(join(SRC, name, "graph.json")));
    assert(parsed.ok, "graph.json must parse");
    const graph = parsed.value;

    test("no node card overlaps another", () => {
      expect(overlappingPairs(nodeRectangles(graph))).toEqual([]);
    });

    test("every wire runs from a column on the left to a column on the right", () => {
      const at = new Map(graph.nodes.map((node) => [node.id, node.position]));
      for (const edge of graph.edges) {
        const from = at.get(edge.from.node);
        const to = at.get(edge.to.node);
        expect(from && to && from.x < to.x, `${edge.from.node} -> ${edge.to.node}`).toBe(true);
      }
    });

    test("the output node sits in the last column", () => {
      const output = graph.nodes.find((node) => node.type === "output");
      expect(output?.position.x).toBe(Math.max(...graph.nodes.map((node) => node.position.x)));
    });
  },
);
