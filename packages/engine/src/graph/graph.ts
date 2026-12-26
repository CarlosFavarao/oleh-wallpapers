import { err, ok, type Result } from "../result";
import type { NodeType, PortType } from "./catalog";
import { graphSchema } from "./graph-schema";

export type NodeId = string & { readonly __brand: "NodeId" };
export type GroupId = string & { readonly __brand: "GroupId" };
export type GradientStop = { readonly at: number; readonly color: string };
export type GraphValue = number | string | readonly GradientStop[];
export type GraphNode = {
  readonly id: NodeId;
  readonly type: NodeType;
  readonly position: { readonly x: number; readonly y: number };
  readonly values?: Readonly<Record<string, GraphValue>>;
};
export type PortRef = { readonly node: NodeId; readonly port: string };
export type GraphEdge = { readonly from: PortRef; readonly to: PortRef };
export type GroupInputPort = {
  readonly name: string;
  readonly type: PortType;
  readonly default?: GraphValue;
};
export type GroupOutputPort = { readonly name: string; readonly type: PortType };
export type GraphGroup = {
  readonly id: GroupId;
  readonly name: string;
  readonly inputs: readonly GroupInputPort[];
  readonly outputs: readonly GroupOutputPort[];
  readonly nodes: readonly GraphNode[];
  readonly edges: readonly GraphEdge[];
};
export type Graph = {
  readonly graphVersion: 1 | 2;
  readonly groups?: readonly GraphGroup[];
  readonly nodes: readonly GraphNode[];
  readonly edges: readonly GraphEdge[];
};

export type GraphError = {
  readonly node: NodeId | null;
  readonly port: string | null;
  readonly path: string;
  readonly message: string;
  readonly groups?: readonly GroupId[];
  readonly instances?: readonly NodeId[];
};

export const MAX_GRAPH_ERRORS = 50;

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null
    ? Object.fromEntries(Object.entries(value))
    : null;
}

function nodeIdAt(json: unknown, index: number): NodeId | null {
  const nodes = asRecord(json)?.nodes;
  const id = Array.isArray(nodes) ? asRecord(nodes[index])?.id : undefined;
  return typeof id === "string" ? (id as NodeId) : null;
}

function edgeEndAt(json: unknown, index: number, end: string): Record<string, unknown> | null {
  const edges = asRecord(json)?.edges;
  return Array.isArray(edges) ? asRecord(asRecord(edges[index])?.[end]) : null;
}

function locateIn(path: readonly PropertyKey[], json: unknown): Pick<GraphError, "node" | "port"> {
  const [section, index, field, key] = path;
  if (typeof index !== "number") return { node: null, port: null };
  if (section === "nodes") {
    return {
      node: nodeIdAt(json, index),
      port: field === "values" && key !== undefined ? String(key) : null,
    };
  }
  if (section === "edges" && typeof field === "string") {
    const end = edgeEndAt(json, index, field);
    const node = end?.node;
    const port = end?.port;
    return {
      node: typeof node === "string" ? (node as NodeId) : null,
      port: typeof port === "string" ? port : null,
    };
  }
  return { node: null, port: null };
}

function locate(path: readonly PropertyKey[], json: unknown): Omit<GraphError, "path" | "message"> {
  const [section, index, ...rest] = path;
  if (section !== "groups" || typeof index !== "number") return locateIn(path, json);
  const groups = asRecord(json)?.groups;
  const group = Array.isArray(groups) ? groups[index] : undefined;
  const id = asRecord(group)?.id;
  return {
    ...locateIn(rest, group),
    ...(typeof id === "string" ? { groups: [id as GroupId] } : {}),
  };
}

export function parseGraph(json: unknown): Result<Graph, GraphError[]> {
  let result: ReturnType<typeof graphSchema.safeParse>;
  try {
    result = graphSchema.safeParse(json);
  } catch {
    return err([{ node: null, port: null, path: "", message: "could not be read" }]);
  }
  if (result.success) return ok(result.data);
  return err(
    result.error.issues.slice(0, MAX_GRAPH_ERRORS).map((issue) => ({
      ...locate(issue.path, json),
      path: issue.path.map(String).join("."),
      message: issue.message,
    })),
  );
}
