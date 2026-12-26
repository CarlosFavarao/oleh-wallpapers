import { hexColorToNumber } from "../color";
import type { Manifest } from "../manifest/manifest";
import { NODE_CATALOG } from "./catalog";
import {
  CompileFailure,
  graphWires,
  inputResolver,
  type Produced,
  reachableFrom,
  stableTopologicalOrder,
  wireKey,
} from "./compile-shared";
import { block, type LayerDraw, type LayerEnv, layerCode } from "./emit-layer";
import { type EmitScope, emitNode, isLayerNodeType } from "./emit-node";
import { renderHelpers } from "./generated-helpers";
import type { Graph, GraphNode } from "./graph";
import { colorLiteral } from "./literals";
import { graphRates } from "./rate";

const MAX_LAYER_VISITS = 1024;
const LAYER_PORTS: Readonly<Record<string, readonly string[]>> = {
  scene: ["layer1", "layer2", "layer3", "layer4", "layer5", "layer6", "layer7", "layer8"],
  stack: ["a", "b", "c", "d"],
};

export function compileScene(graph: Graph, manifest: Manifest, scene: GraphNode): string {
  const indexById = new Map(graph.nodes.map((node, index) => [node.id as string, index]));
  const nodeAt = (id: string): GraphNode | undefined => graph.nodes[indexById.get(id) ?? -1];
  const wires = graphWires(graph);
  const rates = graphRates(graph);
  const produced: Produced = new Map();
  const scope: EmitScope = { tables: [], helpers: new Set() };
  const order = stableTopologicalOrder(graph, reachableFrom(graph, scene));

  const isCellRate = (node: GraphNode): boolean =>
    node.type !== "cell" &&
    NODE_CATALOG[node.type].outputs.some(
      (output) => output.type !== "layer" && rates(node.id, output.name) === "cell",
    );

  function emitValue(index: number): string[] {
    const node = graph.nodes[index];
    if (!node) return [];
    const resolve = inputResolver(node, wires, produced);
    const code = emitNode({
      node,
      index,
      manifest,
      scope,
      input: (name) => resolve(name) ?? "undefined",
      isWired: (name) => wires.has(wireKey(node.id, name)),
    });
    produced.set(node.id, code.outputs);
    return [...code.statements];
  }

  const frameValues = order.flatMap((index) => {
    const node = graph.nodes[index];
    return node && !isLayerNodeType(node.type) && !isCellRate(node) ? emitValue(index) : [];
  });

  function cellStatements(layer: GraphNode): string[] {
    const needed = new Set<string>();
    const pending = [layer.id as string];
    for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
      for (const edge of graph.edges) {
        if (edge.to.node !== id) continue;
        const source = nodeAt(edge.from.node);
        if (!source || !isCellRate(source) || needed.has(source.id)) continue;
        needed.add(source.id);
        pending.push(source.id);
      }
    }
    return order.flatMap((index) => {
      const node = graph.nodes[index];
      return node && needed.has(node.id) ? emitValue(index) : [];
    });
  }

  const defaultFg = colorLiteral(hexColorToNumber(manifest.render.foreground));
  const defaultBg = colorLiteral(hexColorToNumber(manifest.render.background));
  const env: LayerEnv = {
    scope,
    defaultFg,
    defaultBg,
    input: (node, name) => inputResolver(node, wires, produced)(name),
    isWired: (node, name) => wires.has(wireKey(node.id, name)),
    inputRate: (node, name) => {
      const wire = wires.get(wireKey(node.id, name));
      return wire && rates(wire.node, wire.port) === "cell" ? "cell" : "frame";
    },
    cellStatements,
  };

  const draws: LayerDraw[] = [];
  let visits = 0;
  function expand(node: GraphNode) {
    visits += 1;
    if (visits > MAX_LAYER_VISITS) {
      throw new CompileFailure(scene.id, `draws more than ${MAX_LAYER_VISITS} layer connections`);
    }
    const ports = LAYER_PORTS[node.type];
    if (!ports) {
      draws.push({ node, index: indexById.get(node.id) ?? 0, slot: draws.length });
      return;
    }
    for (const port of ports) {
      const wire = wires.get(wireKey(node.id, port));
      const source = wire && nodeAt(wire.node);
      if (source) expand(source);
    }
  }
  expand(scene);

  const layerLines = draws.flatMap((draw) => layerCode(env, draw));
  const lines = [...frameValues, ...layerLines];
  const sections = [
    renderHelpers(scope.helpers).join("\n\n"),
    [...new Set(scope.tables)].join("\n"),
    block("export function frame(ctx, state, grid)", lines).join("\n"),
  ].filter((section) => section.length > 0);
  return `${sections.join("\n\n")}\n`;
}
