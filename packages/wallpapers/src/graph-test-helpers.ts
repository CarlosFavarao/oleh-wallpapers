import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  compileGraph,
  type Graph,
  type GraphEdge,
  type GraphGroup,
  type GraphNode,
  NODE_CATALOG,
  type NodeSpec,
  parseGraph,
  parseManifest,
  parseSprite,
  type Sprite,
} from "@oleh-wallpapers/engine";
import { assert } from "vitest";

export const SRC = import.meta.dirname;

export function graphFolders(root: string = SRC): string[] {
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => {
      const folder = join(root, entry.name);
      return [...(existsSync(join(folder, "graph.json")) ? [folder] : []), ...graphFolders(folder)];
    })
    .sort();
}

export function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"));
}

export function readSprites(folder: string): Sprite[] {
  const directory = join(folder, "sprites");
  if (!existsSync(directory)) return [];
  return readdirSync(directory)
    .filter((file) => file.endsWith(".json"))
    .sort()
    .map((file) => {
      const sprite = parseSprite(file.slice(0, -".json".length), readJson(join(directory, file)));
      assert(sprite.ok, `sprites/${file} must parse`);
      return sprite.value;
    });
}

export function compileFolder(folder: string): string {
  const graph = parseGraph(readJson(join(folder, "graph.json")));
  assert(graph.ok, "graph.json must parse");
  const manifest = parseManifest(readJson(join(folder, "manifest.json")));
  assert(manifest.ok, "manifest.json must parse");
  const spriteNames = readSprites(folder).map((sprite) => sprite.name);
  const compiled = compileGraph(graph.value, manifest.value, spriteNames);
  assert(compiled.ok, "graph.json must compile");
  return compiled.value;
}

export const NODE_WIDTH = 184;
export const NODE_GAP = 24;

export type Rectangle = { id: string; left: number; top: number; right: number; bottom: number };

export type Scope = {
  readonly name: string;
  readonly nodes: readonly GraphNode[];
  readonly edges: readonly GraphEdge[];
  readonly owner: GraphGroup | null;
};

export function graphScopes(graph: Graph): Scope[] {
  return [
    { name: "graph", nodes: graph.nodes, edges: graph.edges, owner: null },
    ...(graph.groups ?? []).map((group) => ({
      name: `group ${group.id}`,
      nodes: group.nodes,
      edges: group.edges,
      owner: group,
    })),
  ];
}

function valueLines(node: GraphNode, spec: NodeSpec, wired: ReadonlySet<string>): number {
  const unwired = spec.inputs.filter((input) => !wired.has(`${node.id}.${input.name}`)).length;
  const own = (name: string) => node.values?.[name];
  const lines = spec.values.map((value) => {
    if (value.kind === "text") return String(own(value.name) ?? value.default).split("\n").length;
    if (value.kind === "stops") return ((own(value.name) as unknown[]) ?? value.default).length;
    return 1;
  });
  return unwired + lines.reduce((sum, count) => sum + count, 0);
}

function cardShape(
  node: GraphNode,
  scope: Scope,
  groups: readonly GraphGroup[],
  wired: ReadonlySet<string>,
): { ports: number; lines: number } {
  if (node.type === "groupInput") return { ports: scope.owner?.inputs.length ?? 0, lines: 0 };
  if (node.type === "groupOutput") return { ports: scope.owner?.outputs.length ?? 0, lines: 0 };
  if (node.type === "group") {
    const group = groups.find((candidate) => candidate.id === node.values?.group);
    const inputs = group?.inputs ?? [];
    const unwired = inputs.filter((input) => !wired.has(`${node.id}.${input.name}`)).length;
    return { ports: Math.max(inputs.length, group?.outputs.length ?? 0), lines: 1 + unwired };
  }
  const spec = NODE_CATALOG[node.type];
  return {
    ports: Math.max(spec.inputs.length, spec.outputs.length),
    lines: valueLines(node, spec, wired),
  };
}

export function nodeRectangles(scope: Scope, groups: readonly GraphGroup[] = []): Rectangle[] {
  const wired = new Set(scope.edges.map((edge) => `${edge.to.node}.${edge.to.port}`));
  return scope.nodes.map((node) => {
    const { ports, lines } = cardShape(node, scope, groups, wired);
    const height = 40 + 20 * ports + 16 * lines;
    const { x, y } = node.position;
    return {
      id: node.id,
      left: x,
      top: y,
      right: x + NODE_WIDTH + NODE_GAP,
      bottom: y + height + NODE_GAP,
    };
  });
}

export function overlappingPairs(rectangles: readonly Rectangle[]): string[] {
  const pairs: string[] = [];
  rectangles.forEach((a, index) => {
    for (const b of rectangles.slice(index + 1)) {
      const apart =
        a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
      if (!apart) pairs.push(`${a.id}/${b.id}`);
    }
  });
  return pairs;
}
