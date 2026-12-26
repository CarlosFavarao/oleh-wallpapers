import type { Manifest } from "../manifest/manifest";
import { expandGroups, type FlatGraph } from "./expand";
import {
  type Graph,
  type GraphError,
  type GraphGroup,
  MAX_GRAPH_ERRORS,
  type NodeId,
} from "./graph";
import {
  checkCycles,
  checkEdge,
  checkNodeVersions,
  checkOutputCount,
  checkParamNodes,
  checkRates,
  checkRequiredValues,
  checkSpriteLayers,
  checkSpriteNames,
  type Nodes,
} from "./graph-checks";
import { checkGroupScope } from "./group-checks";
import { type GroupTable, portLookup } from "./ports";
import { flatGraphRates } from "./rate";

function orderKey(error: GraphError): number[] {
  const parts = error.path.split(".");
  const inGroup = parts[0] === "groups";
  const [section, index] = inGroup ? parts.slice(2) : parts;
  const local = index === undefined ? [0, 0] : [section === "nodes" ? 1 : 2, Number(index)];
  return inGroup ? [1, Number(parts[1] ?? 0), ...local] : [0, ...local];
}

function byGraphOrder(a: GraphError, b: GraphError): number {
  const keyA = orderKey(a);
  const keyB = orderKey(b);
  for (const [position, value] of keyA.entries()) {
    const difference = value - (keyB[position] ?? 0);
    if (difference !== 0) return difference;
  }
  return keyA.length - keyB.length;
}

type Scope = {
  readonly graph: Graph;
  readonly owner: GraphGroup | null;
  readonly base: string;
};

function inScope(scope: Scope, errors: readonly GraphError[]): GraphError[] {
  const groups = scope.owner ? { groups: [scope.owner.id] } : {};
  return errors.map((error) => ({ ...error, path: scope.base + error.path, ...groups }));
}

function checkScope(
  scope: Scope,
  groups: GroupTable,
  manifest: Manifest,
  spriteNames: ReadonlySet<string>,
): GraphError[] {
  const { graph, owner } = scope;
  const nodes: Nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const ports = portLookup(groups, owner, manifest);
  const wired = new Set<string>();
  return inScope(scope, [
    ...checkParamNodes(graph, manifest),
    ...checkNodeVersions(graph),
    ...checkRequiredValues(graph),
    ...checkSpriteLayers(graph),
    ...checkSpriteNames(graph, spriteNames),
    ...(owner ? [] : checkOutputCount(graph)),
    ...checkGroupScope(graph, owner, groups),
    ...graph.edges.flatMap((edge, index) => checkEdge(edge, index, nodes, ports, wired)),
  ]);
}

function fromFlat(error: GraphError, flat: FlatGraph, probed: boolean): GraphError {
  const node = error.node === null ? undefined : flat.nodeOrigins.get(error.node);
  const [section, index, ...rest] = error.path.split(".");
  const edge = section === "edges" ? flat.edgeOrigins[Number(index)] : undefined;
  const origin = edge ?? node;
  const groups = origin?.groups ?? [];
  const instances = (origin?.instances ?? []).slice(probed ? 1 : 0);
  return {
    ...error,
    node: node?.node ?? error.node,
    path: edge ? [edge.path, ...rest].join(".") : (node?.path ?? error.path),
    ...(groups.length > 0 ? { groups } : {}),
    ...(instances.length > 0 ? { instances } : {}),
  };
}

function checkFlat(flat: FlatGraph, manifest: Manifest, probed: boolean): GraphError[] {
  const nodes: Nodes = new Map(flat.graph.nodes.map((node) => [node.id, node]));
  return [
    ...checkCycles(flat.graph),
    ...checkRates(flat.graph, nodes, manifest, flatGraphRates(flat.graph)),
  ].map((error) => fromFlat(error, flat, probed));
}

function probeOf(graph: Graph, group: GraphGroup): Graph {
  return {
    graphVersion: graph.graphVersion,
    ...(graph.groups ? { groups: graph.groups } : {}),
    nodes: [
      {
        id: "use" as NodeId,
        type: "group",
        position: { x: 0, y: 0 },
        values: { group: group.id },
      },
    ],
    edges: [],
  };
}

function unique(errors: readonly GraphError[]): GraphError[] {
  const seen = new Set<string>();
  return errors.filter((error) => {
    const key = JSON.stringify([
      error.groups ?? [],
      error.instances ?? [],
      error.node,
      error.port,
      error.path,
      error.message,
    ]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export type CheckedGraph = {
  readonly errors: GraphError[];
  readonly flat: FlatGraph | null;
};

export function checkGraph(
  graph: Graph,
  manifest: Manifest,
  spriteNames: readonly string[] = [],
): CheckedGraph {
  const groupList = graph.groups ?? [];
  const groups: GroupTable = new Map(groupList.map((group) => [group.id as string, group]));
  const sprites = new Set(spriteNames);
  const scopes: Scope[] = [
    { graph, owner: null, base: "" },
    ...groupList.map((group, index) => ({
      graph: { graphVersion: graph.graphVersion, nodes: group.nodes, edges: group.edges },
      owner: group,
      base: `groups.${index}.`,
    })),
  ];
  const main = expandGroups(graph);
  const reached = new Set(main.reached);
  const errors = [
    ...(graph.graphVersion === 1 && groupList.length > 0
      ? [{ node: null, port: null, path: "groups", message: "groups need graphVersion 2" }]
      : []),
    ...scopes.flatMap((scope) => checkScope(scope, groups, manifest, sprites)),
    ...main.errors,
    ...(main.errors.length === 0 ? checkFlat(main.flat, manifest, false) : []),
  ];
  for (const group of groupList) {
    if (reached.has(group.id)) continue;
    const probe = expandGroups(probeOf(graph, group));
    for (const id of probe.reached) reached.add(id);
    errors.push(...probe.errors);
    if (probe.errors.length === 0) errors.push(...checkFlat(probe.flat, manifest, true));
  }
  return {
    errors: unique(errors).sort(byGraphOrder).slice(0, MAX_GRAPH_ERRORS),
    flat: main.errors.length === 0 ? main.flat : null,
  };
}

export function validateGraph(
  graph: Graph,
  manifest: Manifest,
  spriteNames: readonly string[] = [],
): GraphError[] {
  return checkGraph(graph, manifest, spriteNames).errors;
}
