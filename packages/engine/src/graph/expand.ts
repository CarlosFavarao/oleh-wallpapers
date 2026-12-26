import type {
  Graph,
  GraphEdge,
  GraphError,
  GraphGroup,
  GraphNode,
  GraphValue,
  GroupId,
  NodeId,
  PortRef,
} from "./graph";
import { MAX_GRAPH_ERRORS } from "./graph";

export const MAX_EXPANDED_NODES = 2048;
export const MAX_GROUP_USES = 2048;
export const MAX_GROUP_DEPTH = 4;
export const CYCLE_MESSAGE = "closes a cycle; a node cannot depend on its own result";

type Origin = {
  readonly groups: readonly GroupId[];
  readonly instances: readonly NodeId[];
  readonly path: string;
};
export type NodeOrigin = Origin & { readonly node: NodeId };
export type EdgeOrigin = Origin;

export type Resolution =
  | { readonly kind: "ref"; readonly ref: PortRef }
  | { readonly kind: "value"; readonly value: number | string }
  | { readonly kind: "none" }
  | { readonly kind: "cycle" };

export type FlatGraph = {
  readonly graph: Graph;
  readonly nodeOrigins: ReadonlyMap<string, NodeOrigin>;
  readonly edgeOrigins: readonly EdgeOrigin[];
  readonly resolve: (ref: PortRef) => Resolution;
};

export type Expansion = {
  readonly flat: FlatGraph;
  readonly errors: GraphError[];
  readonly reached: ReadonlySet<string>;
};

type Scope = {
  readonly chain: readonly GroupId[];
  readonly instances: readonly NodeId[];
  readonly base: string;
  readonly prefix: string;
  readonly instanceId: string | null;
};

type Virtual =
  | {
      readonly kind: "instance";
      readonly group: GraphGroup;
      readonly values: GraphNode["values"];
      readonly outputId: string;
    }
  | { readonly kind: "input"; readonly instanceId: string | null }
  | { readonly kind: "output" };

type Pending = { readonly from: PortRef; readonly to: PortRef; readonly origin: EdgeOrigin };

const NONE: Resolution = { kind: "none" };
const TYPE_DEFAULTS = { number: 0, color: "#ffffff", char: " " } as const;

function portKey(node: string, port: string): string {
  return `${node}\u0000${port}`;
}

function scalar(value: GraphValue | undefined): number | string | undefined {
  return typeof value === "number" || typeof value === "string" ? value : undefined;
}

type Instance = Extract<Virtual, { kind: "instance" }>;

function unwiredInput(instance: Instance, name: string): Resolution {
  const input = instance.group.inputs.find((candidate) => candidate.name === name);
  if (!input || input.type === "layer") return NONE;
  const value = scalar(instance.values?.[name]) ?? scalar(input.default);
  return { kind: "value", value: value ?? TYPE_DEFAULTS[input.type] };
}

function unwiredOutput(instance: Instance, name: string): Resolution {
  const output = instance.group.outputs.find((candidate) => candidate.name === name);
  if (!output || output.type === "layer") return NONE;
  return { kind: "value", value: TYPE_DEFAULTS[output.type] };
}

export function expandGroups(graph: Graph): Expansion {
  const groups = new Map(
    (graph.groups ?? []).map((group, index) => [group.id as string, { group, index }]),
  );
  const nodes: GraphNode[] = [];
  const nodeOrigins = new Map<string, NodeOrigin>();
  const realIds = new Set<string>();
  const virtuals = new Map<string, Virtual>();
  const upstream = new Map<string, PortRef>();
  const pending: Pending[] = [];
  const wiredReal = new Set<string>();
  const reached = new Set<string>();
  const errors: GraphError[] = [];
  let uses = 0;
  let stopped = false;

  function halt() {
    stopped = true;
  }

  function fail(error: GraphError) {
    if (errors.length < MAX_GRAPH_ERRORS) errors.push(error);
    if (errors.length >= MAX_GRAPH_ERRORS) halt();
  }

  function failAt(scope: Scope, node: NodeId | null, path: string, message: string) {
    fail({
      node,
      port: null,
      path,
      message,
      ...(scope.chain.length > 0 ? { groups: scope.chain } : {}),
    });
  }

  function overflow(message: string) {
    if (stopped) return;
    fail({ node: null, port: null, path: "nodes", message });
    halt();
  }

  function instantiate(scope: Scope, index: number, node: GraphNode, id: string) {
    const name = node.values?.group;
    if (name === undefined) return;
    const path = `${scope.base}nodes.${index}.values.group`;
    const entry = typeof name === "string" ? groups.get(name) : undefined;
    if (!entry) {
      failAt(scope, node.id, path, `refers to the group "${String(name)}", which does not exist`);
      return;
    }
    const { group } = entry;
    if (scope.chain.includes(group.id)) {
      failAt(scope, node.id, path, `uses the group "${group.id}", which would contain itself`);
      return;
    }
    if (scope.chain.length + 1 > MAX_GROUP_DEPTH) {
      failAt(scope, node.id, path, `nests groups deeper than ${MAX_GROUP_DEPTH} levels`);
      return;
    }
    uses += 1;
    if (uses > MAX_GROUP_USES) {
      overflow(`uses groups more than ${MAX_GROUP_USES} times`);
      return;
    }
    reached.add(group.id);
    const outputId = group.nodes.find((inner) => inner.type === "groupOutput")?.id ?? "";
    virtuals.set(id, {
      kind: "instance",
      group,
      values: node.values,
      outputId: `${id}/${outputId}`,
    });
    visit(
      {
        chain: [...scope.chain, group.id],
        instances: [...scope.instances, node.id],
        base: `groups.${entry.index}.`,
        prefix: `${id}/`,
        instanceId: id,
      },
      group.nodes,
      group.edges,
    );
  }

  function visit(scope: Scope, scopeNodes: readonly GraphNode[], scopeEdges: readonly GraphEdge[]) {
    for (const [index, node] of scopeNodes.entries()) {
      if (stopped) return;
      const id = scope.prefix + node.id;
      if (node.type === "groupInput") {
        virtuals.set(id, { kind: "input", instanceId: scope.instanceId });
      } else if (node.type === "groupOutput") {
        virtuals.set(id, { kind: "output" });
      } else if (node.type === "group") {
        instantiate(scope, index, node, id);
      } else if (nodes.length >= MAX_EXPANDED_NODES) {
        overflow(`expands to more than ${MAX_EXPANDED_NODES} nodes`);
      } else {
        nodes.push({ ...node, id: id as NodeId });
        realIds.add(id);
        nodeOrigins.set(id, {
          groups: scope.chain,
          instances: scope.instances,
          path: `${scope.base}nodes.${index}`,
          node: node.id,
        });
      }
    }
    for (const [index, edge] of scopeEdges.entries()) {
      if (stopped) return;
      const from = { node: (scope.prefix + edge.from.node) as NodeId, port: edge.from.port };
      const to = { node: (scope.prefix + edge.to.node) as NodeId, port: edge.to.port };
      if (virtuals.has(to.node)) {
        const key = portKey(to.node, to.port);
        if (!upstream.has(key)) upstream.set(key, from);
      } else if (realIds.has(to.node) && !wiredReal.has(portKey(to.node, to.port))) {
        wiredReal.add(portKey(to.node, to.port));
        pending.push({
          from,
          to,
          origin: {
            groups: scope.chain,
            instances: scope.instances,
            path: `${scope.base}edges.${index}`,
          },
        });
      }
    }
  }

  function step(ref: PortRef, info: Virtual): PortRef | Resolution {
    if (info.kind === "output" || (info.kind === "input" && info.instanceId === null)) return NONE;
    const instanceId = info.kind === "input" ? info.instanceId : ref.node;
    const instance = virtuals.get(instanceId ?? "");
    if (instance?.kind !== "instance") return NONE;
    const isInput = info.kind === "input";
    const wired = upstream.get(portKey(isInput ? (instanceId ?? "") : instance.outputId, ref.port));
    if (wired) return wired;
    return isInput ? unwiredInput(instance, ref.port) : unwiredOutput(instance, ref.port);
  }

  const resolved = new Map<string, Resolution>();

  function resolve(start: PortRef): Resolution {
    const trail: string[] = [];
    const onTrail = new Set<string>();
    let ref = start;
    let result: Resolution = NONE;
    for (;;) {
      const info = virtuals.get(ref.node);
      if (!info) {
        result = realIds.has(ref.node) ? { kind: "ref", ref } : NONE;
        break;
      }
      const key = portKey(ref.node, ref.port);
      const known = resolved.get(key);
      if (known) {
        result = known;
        break;
      }
      if (onTrail.has(key)) {
        result = { kind: "cycle" };
        break;
      }
      onTrail.add(key);
      trail.push(key);
      const next = step(ref, info);
      if ("kind" in next) {
        result = next;
        break;
      }
      ref = next;
    }
    for (const key of trail) resolved.set(key, result);
    return result;
  }

  visit(
    { chain: [], instances: [], base: "", prefix: "", instanceId: null },
    graph.nodes,
    graph.edges,
  );

  const edges: GraphEdge[] = [];
  const edgeOrigins: EdgeOrigin[] = [];
  const literals = new Map<string, Record<string, number | string>>();
  for (const item of pending) {
    if (stopped) break;
    const resolution = resolve(item.from);
    if (resolution.kind === "cycle") {
      fail({
        node: nodeOrigins.get(item.to.node)?.node ?? null,
        port: item.to.port,
        path: item.origin.path,
        message: CYCLE_MESSAGE,
        ...(item.origin.groups.length > 0 ? { groups: item.origin.groups } : {}),
        ...(item.origin.instances.length > 0 ? { instances: item.origin.instances } : {}),
      });
    } else if (resolution.kind === "ref") {
      edges.push({ from: resolution.ref, to: item.to });
      edgeOrigins.push(item.origin);
    } else if (resolution.kind === "value") {
      literals.set(item.to.node, {
        ...literals.get(item.to.node),
        [item.to.port]: resolution.value,
      });
    }
  }
  return {
    flat: {
      graph: {
        graphVersion: graph.graphVersion,
        nodes: nodes.map((node) => {
          const values = literals.get(node.id);
          return values ? { ...node, values: { ...node.values, ...values } } : node;
        }),
        edges,
      },
      nodeOrigins,
      edgeOrigins,
      resolve,
    },
    errors,
    reached,
  };
}
