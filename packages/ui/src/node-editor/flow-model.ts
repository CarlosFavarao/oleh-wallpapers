import {
  type Graph,
  type GraphError,
  type GraphNode,
  type Manifest,
  type NodeSpec,
  outputType,
  type PortType,
} from "@oleh-wallpapers/engine";
import type { Edge, Node } from "@xyflow/react";
import { connectedInputs, isPermanentNode, specOf } from "./graph-ops";

export type ValueSummary = { readonly label: string; readonly text: string };

export type NodeData = {
  readonly node: GraphNode;
  readonly spec: NodeSpec;
  readonly outputTypes: Readonly<Record<string, PortType | null>>;
  readonly connected: readonly string[];
  readonly linkedOutputs: readonly string[];
  readonly errors: readonly string[];
  readonly summary: readonly ValueSummary[];
};

export type FlowNode = Node<NodeData, "oleh">;

export function errorLine(error: GraphError): string {
  return error.port ? `${error.port}: ${error.message}` : error.message;
}

function describeValue(value: unknown): string {
  if (Array.isArray(value)) return `${value.length} stops`;
  if (typeof value === "string") return value.split("\n")[0] ?? "";
  return String(value);
}

function summarize(node: GraphNode, spec: NodeSpec, connected: ReadonlySet<string>) {
  const entries: ValueSummary[] = [];
  const values = node.values ?? {};
  for (const input of spec.inputs) {
    if (connected.has(input.name) || input.type === "layer") continue;
    const value = values[input.name] ?? input.default;
    entries.push({ label: input.label, text: value === null ? "Default" : describeValue(value) });
  }
  for (const value of spec.values) {
    const shown = values[value.name] ?? ("default" in value ? value.default : undefined);
    if (shown === undefined || shown === "") continue;
    entries.push({ label: value.label, text: describeValue(shown) });
  }
  return entries;
}

export function ariaLabelOf(spec: NodeSpec, linked: number, invalid: boolean): string {
  const noun = linked === 1 ? "input" : "inputs";
  return `${spec.label} node, ${linked} ${noun} connected${invalid ? ", has errors" : ""}`;
}

export function buildNodes(
  graph: Graph,
  manifest: Manifest,
  errors: readonly GraphError[],
  previous: readonly FlowNode[],
): FlowNode[] {
  const before = new Map(previous.map((node) => [node.id, node]));
  return graph.nodes.map((node): FlowNode => {
    const spec = specOf(node);
    const wired = new Set(
      graph.edges.filter((edge) => edge.to.node === node.id).map((edge) => edge.to.port),
    );
    const last = before.get(node.id);
    const outputTypes: Record<string, PortType | null> = {};
    for (const out of spec.outputs) outputTypes[out.name] = outputType(node, out.name, manifest);
    const messages = errors.filter((error) => error.node === node.id).map(errorLine);
    return {
      id: node.id,
      type: "oleh",
      position: last?.dragging ? last.position : node.position,
      selected: last?.selected ?? false,
      dragging: last?.dragging ?? false,
      ...(last?.measured ? { measured: last.measured } : {}),
      deletable: !isPermanentNode(node.type),
      ariaLabel: ariaLabelOf(spec, connectedInputs(graph, node.id), messages.length > 0),
      data: {
        node,
        spec,
        outputTypes,
        connected: [...wired],
        linkedOutputs: [
          ...new Set(
            graph.edges.filter((edge) => edge.from.node === node.id).map((edge) => edge.from.port),
          ),
        ],
        errors: messages,
        summary: summarize(node, spec, wired),
      },
    };
  });
}

export function edgeId(edge: Graph["edges"][number]): string {
  return `${edge.from.node}.${edge.from.port}->${edge.to.node}.${edge.to.port}`;
}

export function buildEdges(graph: Graph, previous: readonly Edge[]): Edge[] {
  const selected = new Set(previous.filter((edge) => edge.selected).map((edge) => edge.id));
  return graph.edges.map((edge) => ({
    id: edgeId(edge),
    source: edge.from.node,
    sourceHandle: edge.from.port,
    target: edge.to.node,
    targetHandle: edge.to.port,
    selected: selected.has(edgeId(edge)),
    ariaLabel: `Link from ${edge.from.node} ${edge.from.port} to ${edge.to.node} ${edge.to.port}`,
  }));
}
