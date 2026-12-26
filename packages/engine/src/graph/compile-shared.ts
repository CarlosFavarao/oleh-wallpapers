import { hexColorToNumber } from "../color";
import { type InputSpec, NODE_CATALOG } from "./catalog";
import type { Graph, GraphError, GraphNode, NodeId } from "./graph";
import { colorLiteral, numberLiteral, stringLiteral } from "./literals";

export class CompileFailure extends Error {
  readonly error: GraphError;

  constructor(node: NodeId | null, message: string) {
    super(message);
    this.error = { node, port: null, path: "", message };
  }
}

export function reachableFrom(graph: Graph, root: GraphNode | undefined): Set<string> {
  const incoming = new Map<string, string[]>();
  for (const edge of graph.edges) {
    incoming.set(edge.to.node, [...(incoming.get(edge.to.node) ?? []), edge.from.node]);
  }
  const reached = new Set<string>();
  const pending = root ? [root.id as string] : [];
  for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
    if (reached.has(id)) continue;
    reached.add(id);
    pending.push(...(incoming.get(id) ?? []));
  }
  return reached;
}

export function stableTopologicalOrder(graph: Graph, reached: ReadonlySet<string>): number[] {
  const indexById = new Map(graph.nodes.map((node, index) => [node.id as string, index]));
  const dependencies = new Map<number, Set<number>>();
  for (const edge of graph.edges) {
    const from = indexById.get(edge.from.node);
    const to = indexById.get(edge.to.node);
    if (from === undefined || to === undefined) continue;
    if (!reached.has(edge.to.node)) continue;
    dependencies.set(to, (dependencies.get(to) ?? new Set()).add(from));
  }
  const remaining = graph.nodes.flatMap((node, index) => (reached.has(node.id) ? [index] : []));
  const order: number[] = [];
  const done = new Set<number>();
  while (remaining.length > 0) {
    const position = remaining.findIndex((index) =>
      [...(dependencies.get(index) ?? [])].every((dependency) => done.has(dependency)),
    );
    const [next] = remaining.splice(position, 1);
    if (next === undefined) break;
    order.push(next);
    done.add(next);
  }
  return order;
}

function literalFor(spec: InputSpec, value: number | string): string {
  if (spec.type === "number") return numberLiteral(Number(value));
  if (spec.type === "color") return colorLiteral(hexColorToNumber(String(value)));
  return stringLiteral(String(value));
}

export function inputLiteral(node: GraphNode, spec: InputSpec): string | undefined {
  const own = node.values?.[spec.name];
  if (typeof own === "number" || typeof own === "string") return literalFor(spec, own);
  return spec.default === null ? undefined : literalFor(spec, spec.default);
}

export type Wires = ReadonlyMap<string, { readonly node: NodeId; readonly port: string }>;
export type Produced = Map<string, Readonly<Record<string, string>>>;

export function wireKey(node: string, port: string): string {
  return `${node}\u0000${port}`;
}

export function graphWires(graph: Graph): Wires {
  return new Map(graph.edges.map((edge) => [wireKey(edge.to.node, edge.to.port), edge.from]));
}

export function inputResolver(
  node: GraphNode,
  wires: Wires,
  produced: Produced,
): (name: string) => string | undefined {
  const specs = NODE_CATALOG[node.type].inputs;
  return (name) => {
    const wire = wires.get(wireKey(node.id, name));
    if (wire) return produced.get(wire.node)?.[wire.port];
    const spec = specs.find((entry) => entry.name === name);
    return spec ? inputLiteral(node, spec) : undefined;
  };
}
