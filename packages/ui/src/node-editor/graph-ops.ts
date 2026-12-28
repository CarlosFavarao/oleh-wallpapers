import {
  type Graph,
  type GraphEdge,
  type GraphNode,
  type GraphValue,
  type Manifest,
  type NodeId,
  type NodeSpec,
  outputType,
  type PortRef,
  type PortType,
} from "@oleh-wallpapers/engine";

import { resolveSpec, type ScopedGraph } from "./node-spec";

type Position = GraphNode["position"];

export type Source = {
  readonly ref: PortRef;
  readonly label: string;
};

export function isSinkNode(type: GraphNode["type"]): boolean {
  return type === "output" || type === "scene" || type === "groupOutput";
}

export function isPermanentNode(type: GraphNode["type"]): boolean {
  return isSinkNode(type) || type === "groupInput";
}

export function specOf(node: GraphNode, graph: ScopedGraph): NodeSpec {
  return resolveSpec(node, graph);
}

export function uniqueId(base: string, taken: ReadonlySet<string>): NodeId {
  if (!taken.has(base)) return base as NodeId;
  for (let n = 2; ; n++) {
    const candidate = `${base}-${n}`;
    if (!taken.has(candidate)) return candidate as NodeId;
  }
}

export function nextNodeId(graph: Graph, base: string): NodeId {
  return uniqueId(base, new Set(graph.nodes.map((node) => node.id)));
}

const SEEDED_VALUES: Partial<Record<GraphNode["type"], NonNullable<GraphNode["values"]>>> = {
  travel: { to: 20 },
  pingpong: { to: 20 },
};

export function addNode(
  graph: Graph,
  type: GraphNode["type"],
  position: Position,
  options: { readonly idBase?: string; readonly values?: GraphNode["values"] } = {},
): Graph {
  const values = options.values ?? SEEDED_VALUES[type];
  const node: GraphNode = {
    id: nextNodeId(graph, options.idBase ?? type),
    type,
    position,
    ...(values ? { values } : {}),
  };
  return { ...graph, nodes: [...graph.nodes, node] };
}

export function removeNodes(graph: Graph, ids: ReadonlySet<string>): Graph {
  const doomed = new Set(
    graph.nodes
      .filter((node) => ids.has(node.id) && !isPermanentNode(node.type))
      .map((node) => node.id),
  );
  if (doomed.size === 0) return graph;
  return {
    ...graph,
    nodes: graph.nodes.filter((node) => !doomed.has(node.id)),
    edges: graph.edges.filter((edge) => !doomed.has(edge.from.node) && !doomed.has(edge.to.node)),
  };
}

export function sameRef(a: PortRef, b: PortRef): boolean {
  return a.node === b.node && a.port === b.port;
}

export function removeEdges(graph: Graph, doomed: readonly GraphEdge[]): Graph {
  const edges = graph.edges.filter(
    (edge) => !doomed.some((gone) => sameRef(gone.from, edge.from) && sameRef(gone.to, edge.to)),
  );
  return edges.length === graph.edges.length ? graph : { ...graph, edges };
}

export function moveNodes(graph: Graph, positions: ReadonlyMap<string, Position>): Graph {
  return {
    ...graph,
    nodes: graph.nodes.map((node) => {
      const position = positions.get(node.id);
      return position ? { ...node, position } : node;
    }),
  };
}

export function connect(graph: Graph, from: PortRef, to: PortRef): Graph {
  const kept = graph.edges.filter((edge) => !sameRef(edge.to, to));
  return { ...graph, edges: [...kept, { from, to }] };
}

export function disconnect(graph: Graph, to: PortRef): Graph {
  return { ...graph, edges: graph.edges.filter((edge) => !sameRef(edge.to, to)) };
}

export function setValue(
  graph: Graph,
  id: NodeId,
  name: string,
  value: GraphValue | undefined,
): Graph {
  return {
    ...graph,
    nodes: graph.nodes.map((node) => {
      if (node.id !== id) return node;
      const { [name]: _dropped, ...rest } = node.values ?? {};
      const values = value === undefined ? rest : { ...rest, [name]: value };
      const { values: _old, ...bare } = node;
      return Object.keys(values).length === 0 ? bare : { ...bare, values };
    }),
  };
}

export function inputTypeOf(graph: ScopedGraph, node: GraphNode, port: string): PortType | null {
  return specOf(node, graph).inputs.find((input) => input.name === port)?.type ?? null;
}

export function outputTypeOf(
  graph: ScopedGraph,
  node: GraphNode,
  port: string,
  manifest: Manifest,
): PortType | null {
  if (node.type !== "group" && node.type !== "groupInput") {
    return outputType(node, port, manifest);
  }
  const type = specOf(node, graph).outputs.find((out) => out.name === port)?.type;
  return type === undefined || type === "param" ? null : type;
}

export function canConnect(
  graph: ScopedGraph,
  manifest: Manifest,
  from: PortRef,
  to: PortRef,
): boolean {
  if (from.node === to.node) return false;
  const source = graph.nodes.find((node) => node.id === from.node);
  const target = graph.nodes.find((node) => node.id === to.node);
  if (!source || !target) return false;
  const sourceType = outputTypeOf(graph, source, from.port, manifest);
  const targetType = inputTypeOf(graph, target, to.port);
  return sourceType !== null && sourceType === targetType;
}

export function compatibleSources(
  graph: ScopedGraph,
  manifest: Manifest,
  target: GraphNode,
  port: string,
): readonly Source[] {
  const sources: Source[] = [];
  for (const node of graph.nodes) {
    for (const out of specOf(node, graph).outputs) {
      const ref = { node: node.id, port: out.name };
      if (canConnect(graph, manifest, ref, { node: target.id, port })) {
        sources.push({ ref, label: `${node.id} · ${out.label}` });
      }
    }
  }
  return sources;
}

export function sourceOf(graph: Graph, to: PortRef): PortRef | null {
  return graph.edges.find((edge) => sameRef(edge.to, to))?.from ?? null;
}

export function connectedInputs(graph: Graph, id: NodeId): number {
  return graph.edges.filter((edge) => edge.to.node === id).length;
}
