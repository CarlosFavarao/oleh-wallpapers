import type {
  Graph,
  GraphError,
  GraphNode,
  GraphRates,
  Manifest,
  NodeSpec,
  PortType,
} from "@oleh-wallpapers/engine";
import type { Edge, Node } from "@xyflow/react";
import { connectedInputs, isPermanentNode, outputTypeOf, specOf } from "./graph-ops";

export type ValueSummary = { readonly label: string; readonly text: string };

export type NodeData = {
  readonly node: GraphNode;
  readonly spec: NodeSpec;
  readonly outputTypes: Readonly<Record<string, PortType | null>>;
  readonly connected: readonly string[];
  readonly linkedOutputs: readonly string[];
  readonly errors: readonly string[];
  readonly portErrors: Readonly<Record<string, string>>;
  readonly cellPorts: readonly string[];
  readonly summary: readonly ValueSummary[];
};

export type FlowNode = Node<NodeData, "oleh">;

export function errorLine(error: GraphError): string {
  return error.port ? `${error.port}: ${error.message}` : error.message;
}

export function nodeErrors(errors: readonly GraphError[], id: string): GraphError[] {
  return errors.filter((error) => error.node === id);
}

export function portErrorsOf(errors: readonly GraphError[]): Record<string, string> {
  const byPort: Record<string, string> = {};
  for (const error of errors) {
    if (error.port !== null && byPort[error.port] === undefined) byPort[error.port] = error.message;
  }
  return byPort;
}

function cellPortsOf(graph: Graph, node: GraphNode, spec: NodeSpec, rates: GraphRates): string[] {
  const ports: string[] = [];
  for (const input of spec.inputs) {
    const edge = graph.edges.find(
      (item) => item.to.node === node.id && item.to.port === input.name,
    );
    if (edge && rates(edge.from.node, edge.from.port) === "cell") ports.push(input.name);
  }
  for (const out of spec.outputs) {
    if (rates(node.id, out.name) === "cell") ports.push(out.name);
  }
  return ports;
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

export function ariaLabelOf(
  spec: NodeSpec,
  linked: number,
  invalid: boolean,
  opensGroup = false,
): string {
  const noun = linked === 1 ? "input" : "inputs";
  const kind = opensGroup ? "group" : "node";
  return [
    `${spec.label} ${kind}, ${linked} ${noun} connected`,
    invalid ? "has errors" : null,
    opensGroup ? "press Enter to open" : null,
  ]
    .filter(Boolean)
    .join(", ");
}

export function buildNodes(
  graph: Graph,
  manifest: Manifest,
  errors: readonly GraphError[],
  previous: readonly FlowNode[],
  rates: GraphRates,
): FlowNode[] {
  const before = new Map(previous.map((node) => [node.id, node]));
  return graph.nodes.map((node): FlowNode => {
    const spec = specOf(node, graph);
    const wired = new Set(
      graph.edges.filter((edge) => edge.to.node === node.id).map((edge) => edge.to.port),
    );
    const last = before.get(node.id);
    const outputTypes: Record<string, PortType | null> = {};
    for (const out of spec.outputs) {
      outputTypes[out.name] = outputTypeOf(graph, node, out.name, manifest);
    }
    const own = nodeErrors(errors, node.id);
    const messages = own.map(errorLine);
    return {
      id: node.id,
      type: "oleh",
      position: last?.dragging ? last.position : node.position,
      selected: last?.selected ?? false,
      dragging: last?.dragging ?? false,
      ...(last?.measured ? { measured: last.measured } : {}),
      deletable: !isPermanentNode(node.type),
      ariaLabel: ariaLabelOf(
        spec,
        connectedInputs(graph, node.id),
        messages.length > 0,
        node.type === "group",
      ),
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
        portErrors: portErrorsOf(own),
        cellPorts: cellPortsOf(graph, node, spec, rates),
        summary: summarize(node, spec, wired),
      },
    };
  });
}

export function edgeId(edge: Graph["edges"][number]): string {
  return `${edge.from.node}.${edge.from.port}->${edge.to.node}.${edge.to.port}`;
}

export function buildEdges(
  graph: Graph,
  previous: readonly Edge[],
  errors: readonly GraphError[],
): Edge[] {
  const selected = new Set(previous.filter((edge) => edge.selected).map((edge) => edge.id));
  return graph.edges.map((edge) => {
    const failure = nodeErrors(errors, edge.to.node).find((error) => error.port === edge.to.port);
    return {
      id: edgeId(edge),
      source: edge.from.node,
      sourceHandle: edge.from.port,
      target: edge.to.node,
      targetHandle: edge.to.port,
      selected: selected.has(edgeId(edge)),
      ...(failure ? { className: "invalid" } : {}),
      ariaLabel: `Link from ${edge.from.node} ${edge.from.port} to ${edge.to.node} ${edge.to.port}${
        failure ? `, error: ${failure.message}` : ""
      }`,
    };
  });
}
