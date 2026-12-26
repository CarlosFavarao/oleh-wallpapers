import type { Manifest } from "../manifest/manifest";
import { findInput, NODE_CATALOG, outputType } from "./catalog";
import { CYCLE_MESSAGE } from "./expand";
import type { Graph, GraphEdge, GraphError, GraphNode } from "./graph";
import type { PortLookup } from "./ports";
import type { GraphRates } from "./rate";

export type Nodes = ReadonlyMap<string, GraphNode>;

export function checkParamNodes(graph: Graph, manifest: Manifest): GraphError[] {
  const errors: GraphError[] = [];
  graph.nodes.forEach((node, index) => {
    if (node.type !== "param") return;
    const name = node.values?.name;
    const path = `nodes.${index}.values.name`;
    if (name === undefined) {
      errors.push({ node: node.id, port: null, path, message: "needs the name of a parameter" });
    } else if (typeof name !== "string" || !Object.hasOwn(manifest.params, name)) {
      errors.push({
        node: node.id,
        port: null,
        path,
        message: `refers to the parameter "${String(name)}", which is not in the manifest`,
      });
    }
  });
  return errors;
}

export function checkNodeVersions(graph: Graph): GraphError[] {
  if (graph.graphVersion === 2) return [];
  return graph.nodes.flatMap((node, index) =>
    NODE_CATALOG[node.type].graphVersion === 2
      ? [
          {
            node: node.id,
            port: null,
            path: `nodes.${index}.type`,
            message: `${node.type} needs graphVersion 2`,
          },
        ]
      : [],
  );
}

export function checkRequiredValues(graph: Graph): GraphError[] {
  return graph.nodes.flatMap((node, index) =>
    NODE_CATALOG[node.type].values.flatMap((spec) =>
      spec.kind === "text" && spec.required && node.values?.[spec.name] === undefined
        ? [
            {
              node: node.id,
              port: spec.name,
              path: `nodes.${index}.values.${spec.name}`,
              message: `needs a value for ${spec.name}`,
            },
          ]
        : [],
    ),
  );
}

export function checkSpriteLayers(graph: Graph): GraphError[] {
  return graph.nodes.flatMap((node, index) => {
    if (node.type !== "spriteLayer") return [];
    const hasSprite = node.values?.sprite !== undefined;
    const hasArt = node.values?.art !== undefined;
    if (hasSprite !== hasArt) return [];
    return [
      {
        node: node.id,
        port: null,
        path: `nodes.${index}.values`,
        message: hasSprite
          ? "has both sprite and art; it takes exactly one of them"
          : "needs exactly one of sprite or art",
      },
    ];
  });
}

export function checkOutputCount(graph: Graph): GraphError[] {
  const accepted = graph.graphVersion === 2 ? ["output", "scene"] : ["output"];
  const terminals = graph.nodes
    .map((node, index) => ({ node, index }))
    .filter(({ node }) => accepted.includes(node.type));
  const [first, ...others] = terminals;
  if (!first) {
    const needed = graph.graphVersion === 2 ? "an output or a scene node" : "one output node";
    return [{ node: null, port: null, path: "nodes", message: `needs ${needed}` }];
  }
  return others.map(({ node, index }) => ({
    node: node.id,
    port: null,
    path: `nodes.${index}`,
    message:
      node.type === first.node.type
        ? `is a second ${node.type} node; a graph has exactly one`
        : `a graph ends in output or scene, not both; it already has ${first.node.type}`,
  }));
}

export function checkEdge(
  edge: GraphEdge,
  index: number,
  nodes: Nodes,
  ports: PortLookup,
  wired: Set<string>,
): GraphError[] {
  const from = nodes.get(edge.from.node);
  const to = nodes.get(edge.to.node);
  if (!from || !to || !ports.known(from) || !ports.known(to)) return [];
  const errors: GraphError[] = [];
  const output = ports.output(from, edge.from.port);
  const input = ports.input(to, edge.to.port);
  if (!output) {
    errors.push({
      node: from.id,
      port: edge.from.port,
      path: `edges.${index}.from.port`,
      message: `${from.type} has no output "${edge.from.port}"`,
    });
  }
  if (!input) {
    errors.push({
      node: to.id,
      port: edge.to.port,
      path: `edges.${index}.to.port`,
      message: `${to.type} has no input "${edge.to.port}"`,
    });
  }
  const fromType = output?.type ?? null;
  if (input && fromType && fromType !== input.type) {
    errors.push({
      node: to.id,
      port: edge.to.port,
      path: `edges.${index}.to.port`,
      message: `expects ${input.type} but is connected to ${fromType}`,
    });
  }
  if (input) {
    const key = `${to.id}\u0000${edge.to.port}`;
    if (wired.has(key)) {
      errors.push({
        node: to.id,
        port: edge.to.port,
        path: `edges.${index}.to.port`,
        message: "already has a connection; an input takes only one",
      });
    }
    wired.add(key);
  }
  return errors;
}

export function checkRates(
  graph: Graph,
  nodes: Nodes,
  manifest: Manifest,
  rates: GraphRates,
): GraphError[] {
  return graph.edges.flatMap((edge, index) => {
    const from = nodes.get(edge.from.node);
    const to = nodes.get(edge.to.node);
    const input = to && findInput(to.type, edge.to.port);
    if (!from || !to || !input?.perFrame) return [];
    if (outputType(from, edge.from.port, manifest) !== input.type) return [];
    if (rates(edge.from.node, edge.from.port) !== "cell") return [];
    return [
      {
        node: to.id,
        port: edge.to.port,
        path: `edges.${index}.to.port`,
        message: "depends on the cell, but this input takes one value per frame",
      },
    ];
  });
}

export function checkSpriteNames(graph: Graph, spriteNames: ReadonlySet<string>): GraphError[] {
  return graph.nodes.flatMap((node, index) => {
    const name = node.values?.sprite;
    if (node.type !== "spriteLayer" || typeof name !== "string" || spriteNames.has(name)) return [];
    return [
      {
        node: node.id,
        port: "sprite",
        path: `nodes.${index}.values.sprite`,
        message: `refers to the sprite "${name}", which is not in the package`,
      },
    ];
  });
}

export function checkCycles(graph: Graph): GraphError[] {
  const outgoing = new Map<string, number[]>();
  graph.edges.forEach((edge, index) => {
    const list = outgoing.get(edge.from.node);
    if (list) list.push(index);
    else outgoing.set(edge.from.node, [index]);
  });
  const state = new Map<string, "open" | "done">();
  const errors: GraphError[] = [];

  function visit(id: string) {
    state.set(id, "open");
    for (const index of outgoing.get(id) ?? []) {
      const edge = graph.edges[index];
      if (!edge) continue;
      const next = state.get(edge.to.node);
      if (next === "open") {
        errors.push({
          node: edge.to.node,
          port: edge.to.port,
          path: `edges.${index}`,
          message: CYCLE_MESSAGE,
        });
      } else if (next === undefined) {
        visit(edge.to.node);
      }
    }
    state.set(id, "done");
  }

  for (const node of graph.nodes) {
    if (!state.has(node.id)) visit(node.id);
  }
  return errors;
}
