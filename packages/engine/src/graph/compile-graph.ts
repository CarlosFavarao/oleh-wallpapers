import type { Manifest } from "../manifest/manifest";
import { err, ok, type Result } from "../result";
import { checkGraph } from "./check-graph";
import { compileScene } from "./compile-scene";
import {
  CompileFailure,
  graphWires,
  inputResolver,
  type Produced,
  reachableFrom,
  stableTopologicalOrder,
  wireKey,
} from "./compile-shared";
import { type EmitScope, emitNode, renderDeclaration } from "./emit-node";
import { renderHelpers } from "./generated-helpers";
import type { Graph, GraphError } from "./graph";

function outputObject(fields: Readonly<Record<string, string | undefined>>): string {
  const entries = Object.entries(fields).flatMap(([key, value]) =>
    value === undefined ? [] : [`${key}: ${value}`],
  );
  return `{ ${entries.join(", ")} }`;
}

function compileCells(graph: Graph, manifest: Manifest): string {
  const output = graph.nodes.find((node) => node.type === "output");
  const reached = reachableFrom(graph, output);
  const wires = graphWires(graph);
  const produced: Produced = new Map();
  const scope: EmitScope = { tables: [], helpers: new Set() };
  const body: string[] = [];
  let result = '{ char: " " }';

  for (const index of stableTopologicalOrder(graph, reached)) {
    const node = graph.nodes[index];
    if (!node) continue;
    const resolve = inputResolver(node, wires, produced);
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
      isWired: (name) => wires.has(wireKey(node.id, name)),
    });
    produced.set(node.id, code.outputs);
    body.push(...code.statements.map(renderDeclaration));
  }

  const sections = [
    renderHelpers(scope.helpers).join("\n\n"),
    scope.tables.join("\n"),
    `export function main(cell, ctx) {\n${[...body, `return ${result};`].map((line) => `  ${line}`).join("\n")}\n}`,
  ].filter((section) => section.length > 0);
  return `${sections.join("\n\n")}\n`;
}

export function compileGraph(
  graph: Graph,
  manifest: Manifest,
  spriteNames: readonly string[] = [],
): Result<string, GraphError[]> {
  const { errors, flat } = checkGraph(graph, manifest, spriteNames);
  if (errors.length > 0 || !flat) return err(errors);
  const scene = flat.graph.nodes.find((node) => node.type === "scene");
  try {
    return ok(
      scene ? compileScene(flat.graph, manifest, scene) : compileCells(flat.graph, manifest),
    );
  } catch (failure) {
    if (failure instanceof CompileFailure) return err([failure.error]);
    throw failure;
  }
}
