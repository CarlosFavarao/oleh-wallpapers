import type {
  Graph,
  GraphError,
  GraphGroup,
  GraphNode,
  GroupId,
  NodeId,
} from "@oleh-wallpapers/engine";
import { findGroup, type ScopedGraph } from "./node-spec";

export type PathItem = { readonly group: GroupId; readonly via: NodeId };

export function validPath(graph: Graph, path: readonly PathItem[]): PathItem[] {
  const valid: PathItem[] = [];
  for (const item of path) {
    if (!findGroup(graph, item.group)) break;
    valid.push(item);
  }
  return valid;
}

export function scopeOf(graph: Graph, path: readonly PathItem[]): ScopedGraph {
  const owner = findGroup(graph, path.at(-1)?.group);
  if (!owner) return graph;
  return {
    graphVersion: graph.graphVersion,
    ...(graph.groups ? { groups: graph.groups } : {}),
    nodes: owner.nodes,
    edges: owner.edges,
    owner,
  };
}

export function applyScope(full: Graph, path: readonly PathItem[], edited: Graph): Graph {
  const id = path.at(-1)?.group;
  const groups = edited.groups ?? full.groups;
  if (id === undefined) {
    return {
      graphVersion: edited.graphVersion,
      ...(groups ? { groups } : {}),
      nodes: edited.nodes,
      edges: edited.edges,
    };
  }
  return {
    graphVersion: full.graphVersion,
    nodes: full.nodes,
    edges: full.edges,
    groups: (groups ?? []).map((group) =>
      group.id === id ? { ...group, nodes: edited.nodes, edges: edited.edges } : group,
    ),
  };
}

function matchesPath(error: GraphError, path: readonly PathItem[]): boolean {
  const chain = error.groups ?? [];
  const instances = error.instances ?? [];
  const offset = chain.length - instances.length;
  const sameGroups = path.every(
    (item, index) => index >= chain.length || item.group === chain[index],
  );
  const sameInstances = instances.every((id, index) => {
    const via = path[index + offset]?.via;
    return via === undefined || via === id;
  });
  return sameGroups && sameInstances;
}

function instanceAt(error: GraphError, depth: number): NodeId | null {
  const instances = error.instances ?? [];
  const offset = (error.groups?.length ?? 0) - instances.length;
  return instances[depth - offset] ?? null;
}

export function scopeErrors(
  errors: readonly GraphError[],
  path: readonly PathItem[],
  nodes: readonly GraphNode[],
): GraphError[] {
  const direct: GraphError[] = [];
  const inside = new Map<NodeId, number>();
  const mark = (id: NodeId) => inside.set(id, (inside.get(id) ?? 0) + 1);
  for (const error of errors) {
    const chain = error.groups ?? [];
    if (chain.length < path.length || !matchesPath(error, path)) continue;
    if (chain.length === path.length) {
      const { groups: _groups, instances: _instances, ...rest } = error;
      direct.push(rest);
      continue;
    }
    const instance = instanceAt(error, path.length);
    if (instance !== null) {
      mark(instance);
      continue;
    }
    for (const node of nodes) {
      if (node.type === "group" && node.values?.group === chain[path.length]) mark(node.id);
    }
  }
  const summaries = [...inside].map(
    ([node, count]): GraphError => ({
      node,
      port: null,
      path: "",
      message: `${count} ${count === 1 ? "error" : "errors"} inside this group`,
    }),
  );
  return [...direct, ...summaries];
}

function uses(graph: Graph, group: GraphGroup, target: GroupId, seen: Set<GroupId>): boolean {
  if (group.id === target) return true;
  if (seen.has(group.id)) return false;
  seen.add(group.id);
  return group.nodes.some((node) => {
    const used = node.type === "group" ? findGroup(graph, node.values?.group) : undefined;
    return used !== undefined && uses(graph, used, target, seen);
  });
}

export function usableGroups(graph: Graph, owner: GroupId | undefined): GraphGroup[] {
  const groups = graph.groups ?? [];
  if (owner === undefined) return [...groups];
  return groups.filter((group) => !uses(graph, group, owner, new Set()));
}
