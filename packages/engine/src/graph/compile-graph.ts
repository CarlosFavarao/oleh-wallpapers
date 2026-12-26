import { hexColorToNumber } from "../color";
import type { Manifest } from "../manifest/manifest";
import { err, ok, type Result } from "../result";
import { type InputSpec, NODE_CATALOG } from "./catalog";
import { type EmitScope, emitNode } from "./emit-node";
import { renderHelpers } from "./generated-helpers";
import type { Graph, GraphError, GraphNode } from "./graph";
import { colorLiteral, numberLiteral, stringLiteral } from "./literals";
import { validateGraph } from "./validate";

function reachableFromOutput(graph: Graph): Set<string> {
  const incoming = new Map<string, string[]>();
  for (const edge of graph.edges) {
    incoming.set(edge.to.node, [...(incoming.get(edge.to.node) ?? []), edge.from.node]);
  }
  const output = graph.nodes.find((node) => node.type === "output");
  const reached = new Set<string>();
  const pending = output ? [output.id as string] : [];
  for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
    if (reached.has(id)) continue;
    reached.add(id);
    pending.push(...(incoming.get(id) ?? []));
  }
  return reached;
}

function stableTopologicalOrder(graph: Graph, reached: ReadonlySet<string>): number[] {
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

function inputLiteral(node: GraphNode, spec: InputSpec): string | undefined {
  const own = node.values?.[spec.name];
  if (typeof own === "number" || typeof own === "string") return literalFor(spec, own);
  return spec.default === null ? undefined : literalFor(spec, spec.default);
}

function outputObject(fields: Readonly<Record<string, string | undefined>>): string {
  const entries = Object.entries(fields).flatMap(([key, value]) =>
    value === undefined ? [] : [`${key}: ${value}`],
  );
  return `{ ${entries.join(", ")} }`;
}

export function compileGraph(
  graph: Graph,
  manifest: Manifest,
  spriteNames: readonly string[] = [],
): Result<string, GraphError[]> {
  const errors = validateGraph(graph, manifest, spriteNames);
  if (errors.length > 0) return err(errors);
  if (graph.graphVersion === 2) {
    return err([
      {
        node: null,
        port: null,
        path: "graphVersion",
        message: "graphVersion 2 graphs cannot be compiled yet",
      },
    ]);
  }

  const reached = reachableFromOutput(graph);
  const wires = new Map(
    graph.edges.map((edge) => [`${edge.to.node}\u0000${edge.to.port}`, edge.from] as const),
  );
  const produced = new Map<string, Readonly<Record<string, string>>>();
  const scope: EmitScope = { tables: [], helpers: new Set() };
  const body: string[] = [];
  let result = '{ char: " " }';

  for (const index of stableTopologicalOrder(graph, reached)) {
    const node = graph.nodes[index];
    if (!node) continue;
    const specs = NODE_CATALOG[node.type].inputs;
    const resolve = (name: string): string | undefined => {
      const wire = wires.get(`${node.id}\u0000${name}`);
      if (wire) return produced.get(wire.node)?.[wire.port];
      const spec = specs.find((entry) => entry.name === name);
      return spec ? inputLiteral(node, spec) : undefined;
    };
    if (node.type === "output") {
      result = outputObject({ char: resolve("char"), fg: resolve("fg"), bg: resolve("bg") });
      continue;
    }
    const code = emitNode({
      node,
      index,
      manifest,
      scope,
      input: (name) => resolve(name) ?? "undefined",
      isWired: (name) => wires.has(`${node.id}\u0000${name}`),
    });
    produced.set(node.id, code.outputs);
    body.push(...code.statements);
  }

  const sections = [
    renderHelpers(scope.helpers).join("\n\n"),
    scope.tables.join("\n"),
    `export function main(cell, ctx) {\n${[...body, `return ${result};`].map((line) => `  ${line}`).join("\n")}\n}`,
  ].filter((section) => section.length > 0);
  return ok(`${sections.join("\n\n")}\n`);
}
