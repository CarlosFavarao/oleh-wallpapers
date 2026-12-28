import { findOutput } from "./catalog";
import { expandGroups } from "./expand";
import type { Graph, NodeId } from "./graph";

export type Rate = "frame" | "cell";

export type PortRate = Rate | "none";

export type GraphRates = (node: string, port: string) => PortRate;

const CELL_RATE_PORTS: ReadonlySet<string> = new Set(["x", "y", "u", "v"]);

type Source = { readonly node: string; readonly port: string; readonly input: string };

export function flatGraphRates(
  graph: Graph,
  varying: ReadonlySet<string> = CELL_RATE_PORTS,
): GraphRates {
  const types = new Map(graph.nodes.map((node) => [node.id as string, node.type]));
  const incoming = new Map<string, Source[]>();
  for (const edge of graph.edges) {
    const source = { ...edge.from, input: edge.to.port, node: edge.from.node as string };
    const list = incoming.get(edge.to.node);
    if (list) list.push(source);
    else incoming.set(edge.to.node, [source]);
  }
  const resolved = new Map<string, Rate>();
  const visiting = new Set<string>();

  function outputRate(id: string, port: string, dependsOn: readonly string[] | undefined): Rate {
    const key = `${id}\u0000${port}`;
    const known = resolved.get(key);
    if (known) return known;
    if (visiting.has(key)) return "frame";
    visiting.add(key);
    const sources = (incoming.get(id) ?? []).filter(
      (source) => dependsOn === undefined || dependsOn.includes(source.input),
    );
    const rate = sources.some((source) => portRate(source.node, source.port) === "cell")
      ? "cell"
      : "frame";
    visiting.delete(key);
    resolved.set(key, rate);
    return rate;
  }

  function portRate(id: string, port: string): PortRate {
    const type = types.get(id);
    if (type === undefined) return "frame";
    const output = findOutput(type, port);
    if (output?.type === "layer") return "none";
    if (type === "cell") return varying.has(port) ? "cell" : "frame";
    if (type === "sprite") return "cell";
    return outputRate(id, port, output?.dependsOn);
  }

  return portRate;
}

export function graphRates(graph: Graph): GraphRates {
  const { flat } = expandGroups(graph);
  const rates = flatGraphRates(flat.graph);
  const known = new Set<string>(graph.nodes.map((node) => node.id));
  return (node, port) => {
    if (!known.has(node)) return "frame";
    const resolution = flat.resolve({ node: node as NodeId, port });
    if (resolution.kind === "ref") return rates(resolution.ref.node, resolution.ref.port);
    return resolution.kind === "none" ? "none" : "frame";
  };
}
