import { join, relative } from "node:path";
import { parseGraph } from "@oleh-wallpapers/engine";
import { assert, describe, expect, test } from "vitest";
import {
  graphFolders,
  NODE_GAP,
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

    test("every wire runs to a column on the right, or wraps down to a later row", () => {
      const at = new Map(graph.nodes.map((node) => [node.id, node.position]));
      for (const edge of graph.edges) {
        const from = at.get(edge.from.node);
        const to = at.get(edge.to.node);
        expect(
          from && to && (from.x < to.x || from.y < to.y),
          `${edge.from.node} -> ${edge.to.node}`,
        ).toBe(true);
      }
    });

    test("the output node sits in the last column", () => {
      const output = graph.nodes.find((node) => node.type === "output");
      expect(output?.position.x).toBe(Math.max(...graph.nodes.map((node) => node.position.x)));
    });
    test.runIf(name === "templates/nodes")(
      "opens whole at a readable zoom in the web panel",
      () => {
        const rectangles = nodeRectangles(graph);
        const width = Math.max(...rectangles.map((r) => r.right)) - NODE_GAP;
        const height = Math.max(...rectangles.map((r) => r.bottom)) - NODE_GAP;
        const stage = { width: 663, height: 307 };
        const padding = { top: 72, right: 24, bottom: 24, left: 64 };
        const zoom = Math.min(
          (stage.width - padding.left - padding.right) / width,
          (stage.height - padding.top - padding.bottom) / height,
        );
        expect(zoom).toBeGreaterThanOrEqual(0.38);
      },
    );
  },
);
