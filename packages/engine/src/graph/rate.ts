import { findOutput } from "./catalog";
import type { Graph } from "./graph";

export type Rate = "frame" | "cell";

export type PortRate = Rate | "none";

export type GraphRates = (node: string, port: string) => PortRate;

const CELL_RATE_PORTS: ReadonlySet<string> = new Set(["x", "y", "u", "v"]);

export function graphRates(graph: Graph): GraphRates {
  const types = new Map(graph.nodes.map((node) => [node.id as string, node.type]));
  const incoming = new Map<string, readonly { node: string; port: string }[]>();
  for (const edge of graph.edges) {
    incoming.set(edge.to.node, [...(incoming.get(edge.to.node) ?? []), edge.from]);
  }
  const resolved = new Map<string, Rate>();
  const visiting = new Set<string>();

  function nodeRate(id: string): Rate {
    const known = resolved.get(id);
    if (known) return known;
    if (visiting.has(id)) return "frame";
    visiting.add(id);
    const sources = incoming.get(id) ?? [];
    const rate = sources.some((source) => portRate(source.node, source.port) === "cell")
      ? "cell"
      : "frame";
    visiting.delete(id);
    resolved.set(id, rate);
    return rate;
  }

  function portRate(id: string, port: string): PortRate {
    const type = types.get(id);
    if (type === undefined) return "frame";
    if (findOutput(type, port)?.type === "layer") return "none";
    if (type === "cell") return CELL_RATE_PORTS.has(port) ? "cell" : "frame";
    if (type === "sprite") return "cell";
    return nodeRate(id);
  }

  return portRate;
}
