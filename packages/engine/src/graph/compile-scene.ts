import { hexColorToNumber } from "../color";
import type { Manifest } from "../manifest/manifest";
import { findOutput } from "./catalog";
import {
  CompileFailure,
  graphWires,
  inputResolver,
  type Produced,
  reachableFrom,
  stableTopologicalOrder,
  wireKey,
} from "./compile-shared";
import { block, type CellStatements, type LayerDraw, type LayerEnv, layerCode } from "./emit-layer";
import {
  type EmitScope,
  emitNode,
  isLayerNodeType,
  renderDeclaration,
  type StatementPart,
  statementParts,
} from "./emit-node";
import { renderHelpers } from "./generated-helpers";
import type { Graph, GraphNode } from "./graph";
import { colorLiteral } from "./literals";
import { flatGraphRates } from "./rate";

const MAX_LAYER_VISITS = 1024;
const COLUMN_PORTS: ReadonlySet<string> = new Set(["x", "u"]);
const ROW_PORTS: ReadonlySet<string> = new Set(["y", "v"]);
const LAYER_PORTS: Readonly<Record<string, readonly string[]>> = {
  scene: ["layer1", "layer2", "layer3", "layer4", "layer5", "layer6", "layer7", "layer8"],
  stack: ["a", "b", "c", "d"],
};

export function compileScene(graph: Graph, manifest: Manifest, scene: GraphNode): string {
  const indexById = new Map(graph.nodes.map((node, index) => [node.id as string, index]));
  const nodeAt = (id: string): GraphNode | undefined => graph.nodes[indexById.get(id) ?? -1];
  const wires = graphWires(graph);
  const rates = flatGraphRates(graph);
  const columnRates = flatGraphRates(graph, COLUMN_PORTS);
  const rowRates = flatGraphRates(graph, ROW_PORTS);
  const variesWith = (node: string, port: string): keyof CellStatements => {
    if (columnRates(node, port) !== "cell") return "row";
    return rowRates(node, port) === "cell" ? "cell" : "column";
  };
  const produced: Produced = new Map();
  const scope: EmitScope = { tables: [], helpers: new Set() };
  const order = stableTopologicalOrder(graph, reachableFrom(graph, scene));

  const portKey = (node: string, port: string) => `${node}\u0000${port}`;

  function emitParts(index: number, wanted: (part: StatementPart, node: GraphNode) => boolean) {
    const node = graph.nodes[index];
    if (!node || isLayerNodeType(node.type)) return [];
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
    return statementParts(code)
      .filter((part) => wanted(part, node))
      .flatMap((part) => part.statements);
  }

  const frameValues = order.flatMap((index) => {
    return emitParts(index, (part, owner) => rates(owner.id, part.rateOf) !== "cell");
  });

  function cellStatements(layer: GraphNode, inputs: readonly string[]): CellStatements {
    const needed = new Set<string>();
    const pending: { node: string; dependsOn: readonly string[] | undefined }[] = [
      { node: layer.id, dependsOn: inputs },
    ];
    for (let item = pending.pop(); item !== undefined; item = pending.pop()) {
      for (const edge of graph.edges) {
        if (edge.to.node !== item.node) continue;
        if (item.dependsOn && !item.dependsOn.includes(edge.to.port)) continue;
        const key = portKey(edge.from.node, edge.from.port);
        if (rates(edge.from.node, edge.from.port) !== "cell" || needed.has(key)) continue;
        needed.add(key);
        const source = nodeAt(edge.from.node);
        const dependsOn = source && findOutput(source.type, edge.from.port)?.dependsOn;
        pending.push({ node: edge.from.node, dependsOn });
      }
    }
    const statements = (kind: keyof CellStatements) =>
      order.flatMap((index) =>
        emitParts(
          index,
          (part, owner) =>
            rates(owner.id, part.rateOf) === "cell" &&
            variesWith(owner.id, part.rateOf) === kind &&
            part.uses.some((port) => needed.has(portKey(owner.id, port))),
        ),
      );
    return { row: statements("row"), column: statements("column"), cell: statements("cell") };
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
  const lines = [...frameValues.map(renderDeclaration), ...layerLines];
  const sections = [
    renderHelpers(scope.helpers).join("\n\n"),
    [...new Set(scope.tables)].join("\n"),
    block("export function frame(ctx, state, grid)", lines).join("\n"),
  ].filter((section) => section.length > 0);
  return `${sections.join("\n\n")}\n`;
}
