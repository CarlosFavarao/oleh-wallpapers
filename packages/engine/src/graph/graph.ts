import type { NodeType } from "./catalog";

export type NodeId = string & { readonly __brand: "NodeId" };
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
export type Graph = {
  readonly graphVersion: 1;
  readonly nodes: readonly GraphNode[];
  readonly edges: readonly GraphEdge[];
};

export type GraphError = {
  readonly node: NodeId | null;
  readonly port: string | null;
  readonly path: string;
  readonly message: string;
};
