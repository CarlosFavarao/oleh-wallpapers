import type { Manifest } from "../manifest/manifest";
import { findInput, NODE_CATALOG, outputType } from "./catalog";
import { CYCLE_MESSAGE, expandGroups, type FlatGraph } from "./expand";
import {
  type Graph,
  type GraphEdge,
  type GraphError,
  type GraphGroup,
  type GraphNode,
  MAX_GRAPH_ERRORS,
  type NodeId,
} from "./graph";
import { type GroupTable, type PortLookup, portLookup } from "./ports";
import { flatGraphRates, type GraphRates } from "./rate";
import { checkGroupScope } from "./validate-groups";

type Nodes = ReadonlyMap<string, GraphNode>;

function checkParamNodes(graph: Graph, manifest: Manifest): GraphError[] {
  const errors: GraphError[] = [];
  graph.nodes.forEach((node, index) => {
    if (node.type !== "param") return;
    const name = node.values?.name;
    const path = `nodes.${index}.values.name`;
    if (name === undefined) {
      errors.push({ node: node.id, port: null, path, message: "needs the name of a parameter" });
    } else if (typeof name !== "string" || !Object.hasOwn(manifest.params, name)) {
      errors.push({
        node: node.id,
        port: null,
        path,
        message: `refers to the parameter "${String(name)}", which is not in the manifest`,
      });
    }
  });
  return errors;
}

function checkNodeVersions(graph: Graph): GraphError[] {
  if (graph.graphVersion === 2) return [];
  return graph.nodes.flatMap((node, index) =>
    NODE_CATALOG[node.type].graphVersion === 2
      ? [
          {
            node: node.id,
            port: null,
            path: `nodes.${index}.type`,
            message: `${node.type} needs graphVersion 2`,
          },
        ]
      : [],
  );
}

function checkRequiredValues(graph: Graph): GraphError[] {
  return graph.nodes.flatMap((node, index) =>
    NODE_CATALOG[node.type].values.flatMap((spec) =>
      spec.kind === "text" && spec.required && node.values?.[spec.name] === undefined
        ? [
            {
              node: node.id,
              port: spec.name,
              path: `nodes.${index}.values.${spec.name}`,
              message: `needs a value for ${spec.name}`,
            },
          ]
        : [],
    ),
  );
}

function checkSpriteLayers(graph: Graph): GraphError[] {
  return graph.nodes.flatMap((node, index) => {
    if (node.type !== "spriteLayer") return [];
    const hasSprite = node.values?.sprite !== undefined;
    const hasArt = node.values?.art !== undefined;
    if (hasSprite !== hasArt) return [];
    return [
      {
        node: node.id,
        port: null,
        path: `nodes.${index}.values`,
        message: hasSprite
          ? "has both sprite and art; it takes exactly one of them"
          : "needs exactly one of sprite or art",
      },
    ];
  });
}

function checkOutputCount(graph: Graph): GraphError[] {
  const accepted = graph.graphVersion === 2 ? ["output", "scene"] : ["output"];
  const terminals = graph.nodes
    .map((node, index) => ({ node, index }))
    .filter(({ node }) => accepted.includes(node.type));
  const [first, ...others] = terminals;
  if (!first) {
    const needed = graph.graphVersion === 2 ? "an output or a scene node" : "one output node";
    return [{ node: null, port: null, path: "nodes", message: `needs ${needed}` }];
  }
  return others.map(({ node, index }) => ({
    node: node.id,
    port: null,
    path: `nodes.${index}`,
    message:
      node.type === first.node.type
        ? `is a second ${node.type} node; a graph has exactly one`
        : `a graph ends in output or scene, not both; it already has ${first.node.type}`,
  }));
}

function checkEdge(
  edge: GraphEdge,
  index: number,
  nodes: Nodes,
  ports: PortLookup,
  wired: Set<string>,
): GraphError[] {
  const from = nodes.get(edge.from.node);
  const to = nodes.get(edge.to.node);
  if (!from || !to || !ports.known(from) || !ports.known(to)) return [];
  const errors: GraphError[] = [];
  const output = ports.output(from, edge.from.port);
  const input = ports.input(to, edge.to.port);
  if (!output) {
    errors.push({
      node: from.id,
      port: edge.from.port,
      path: `edges.${index}.from.port`,
      message: `${from.type} has no output "${edge.from.port}"`,
    });
  }
  if (!input) {
    errors.push({
      node: to.id,
      port: edge.to.port,
      path: `edges.${index}.to.port`,
      message: `${to.type} has no input "${edge.to.port}"`,
    });
  }
  const fromType = output?.type ?? null;
  if (input && fromType && fromType !== input.type) {
    errors.push({
      node: to.id,
      port: edge.to.port,
      path: `edges.${index}.to.port`,
      message: `expects ${input.type} but is connected to ${fromType}`,
    });
  }
  if (input) {
    const key = `${to.id}\u0000${edge.to.port}`;
    if (wired.has(key)) {
      errors.push({
        node: to.id,
        port: edge.to.port,
        path: `edges.${index}.to.port`,
        message: "already has a connection; an input takes only one",
      });
    }
    wired.add(key);
  }
  return errors;
}

function checkRates(
  graph: Graph,
  nodes: Nodes,
  manifest: Manifest,
  rates: GraphRates,
): GraphError[] {
  return graph.edges.flatMap((edge, index) => {
    const from = nodes.get(edge.from.node);
    const to = nodes.get(edge.to.node);
    const input = to && findInput(to.type, edge.to.port);
    if (!from || !to || !input?.perFrame) return [];
    if (outputType(from, edge.from.port, manifest) !== input.type) return [];
    if (rates(edge.from.node, edge.from.port) !== "cell") return [];
    return [
      {
        node: to.id,
        port: edge.to.port,
        path: `edges.${index}.to.port`,
        message: "depends on the cell, but this input takes one value per frame",
      },
    ];
  });
}

function checkSpriteNames(graph: Graph, spriteNames: ReadonlySet<string>): GraphError[] {
  return graph.nodes.flatMap((node, index) => {
    const name = node.values?.sprite;
    if (node.type !== "spriteLayer" || typeof name !== "string" || spriteNames.has(name)) return [];
    return [
      {
        node: node.id,
        port: "sprite",
        path: `nodes.${index}.values.sprite`,
        message: `refers to the sprite "${name}", which is not in the package`,
      },
    ];
  });
}

function checkCycles(graph: Graph): GraphError[] {
  const outgoing = new Map<string, number[]>();
  graph.edges.forEach((edge, index) => {
    const list = outgoing.get(edge.from.node);
    if (list) list.push(index);
    else outgoing.set(edge.from.node, [index]);
  });
  const state = new Map<string, "open" | "done">();
  const errors: GraphError[] = [];

  function visit(id: string) {
    state.set(id, "open");
    for (const index of outgoing.get(id) ?? []) {
      const edge = graph.edges[index];
      if (!edge) continue;
      const next = state.get(edge.to.node);
      if (next === "open") {
        errors.push({
          node: edge.to.node,
          port: edge.to.port,
          path: `edges.${index}`,
          message: CYCLE_MESSAGE,
        });
      } else if (next === undefined) {
        visit(edge.to.node);
      }
    }
    state.set(id, "done");
  }

  for (const node of graph.nodes) {
    if (!state.has(node.id)) visit(node.id);
  }
  return errors;
}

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
