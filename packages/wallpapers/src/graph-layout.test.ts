import { join, relative } from "node:path";
import { parseGraph } from "@oleh-wallpapers/engine";
import { assert, describe, expect, test } from "vitest";
import {
  graphFolders,
  graphScopes,
  NODE_GAP,
  nodeRectangles,
  overlappingPairs,
  readJson,
  SRC,
} from "./graph-test-helpers";

const LAST_COLUMN_TYPES = new Set(["output", "scene", "groupOutput"]);

describe.each(graphFolders().map((folder) => relative(SRC, folder).replaceAll("\\", "/")))(
  "%s layout",
  (name) => {
    const parsed = parseGraph(readJson(join(SRC, name, "graph.json")));
    assert(parsed.ok, "graph.json must parse");
    const graph = parsed.value;
    const scopes = graphScopes(graph);

    test.each(scopes)("no node card overlaps another in the $name", (scope) => {
      expect(overlappingPairs(nodeRectangles(scope, graph.groups))).toEqual([]);
    });

    test.each(scopes)(
      "every wire in the $name runs to a column on the right, or wraps down to a later row",
      (scope) => {
        const at = new Map(scope.nodes.map((node) => [node.id, node.position]));
        for (const edge of scope.edges) {
          const from = at.get(edge.from.node);
          const to = at.get(edge.to.node);
          expect(
            from && to && (from.x < to.x || from.y < to.y),
            `${edge.from.node} -> ${edge.to.node}`,
          ).toBe(true);
        }
      },
    );

    test.each(scopes)("the end node of the $name sits in the last column", (scope) => {
      const end = scope.nodes.find((node) => LAST_COLUMN_TYPES.has(node.type));
      expect(end?.position.x).toBe(Math.max(...scope.nodes.map((node) => node.position.x)));
    });

    test.runIf(name === "templates/nodes" || name === "templates/scene")(
      "opens whole at a readable zoom in the web panel",
      () => {
        const [topLevel] = scopes;
        assert(topLevel);
        const rectangles = nodeRectangles(topLevel, graph.groups);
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
