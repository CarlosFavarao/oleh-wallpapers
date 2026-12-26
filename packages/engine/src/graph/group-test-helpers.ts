import { assert } from "vitest";
import { type Graph, parseGraph } from "./graph";

export type NodeJson = {
  readonly id: string;
  readonly type: string;
  readonly position: { readonly x: number; readonly y: number };
  readonly values?: Record<string, unknown>;
};
export type EdgeJson = {
  readonly from: { readonly node: string; readonly port: string };
  readonly to: { readonly node: string; readonly port: string };
};
export type PortJson = { readonly name: string; readonly type: string; readonly default?: unknown };
export type GroupJson = {
  readonly id: string;
  readonly name: string;
  readonly inputs: readonly PortJson[];
  readonly outputs: readonly PortJson[];
  readonly nodes: readonly NodeJson[];
  readonly edges: readonly EdgeJson[];
};
export type GraphJson = {
  readonly graphVersion: number;
  readonly groups?: readonly GroupJson[];
  readonly nodes: readonly NodeJson[];
  readonly edges: readonly EdgeJson[];
};

export function n(id: string, type: string, values?: Record<string, unknown>): NodeJson {
  return { id, type, position: { x: 0, y: 0 }, ...(values ? { values } : {}) };
}

function end(reference: string): { node: string; port: string } {
  const [node = "", port = ""] = reference.split(".");
  return { node, port };
}

export function e(from: string, to: string): EdgeJson {
  return { from: end(from), to: end(to) };
}

export function groupJson(
  id: string,
  body: {
    readonly inputs?: readonly PortJson[];
    readonly outputs: readonly PortJson[];
    readonly nodes: readonly NodeJson[];
    readonly edges?: readonly EdgeJson[];
  },
): GroupJson {
  return { id, name: id, inputs: [], edges: [], ...body };
}

export function graphJson(parts: Partial<GraphJson> & Pick<GraphJson, "nodes">): GraphJson {
  return { graphVersion: 2, edges: [], ...parts };
}

export function parsedGraph(json: unknown): Graph {
  const result = parseGraph(json);
  assert(result.ok, `the graph must parse: ${JSON.stringify(!result.ok && result.error)}`);
  return result.value;
}

export const FISH_GROUP = groupJson("fish", {
  inputs: [{ name: "row", type: "number", default: 10 }],
  outputs: [{ name: "layer", type: "layer" }],
  nodes: [
    n("in", "groupInput"),
    n("swim", "pingpong", { from: 0, to: 60 }),
    n("body", "spriteLayer", { art: "><>" }),
    n("out", "groupOutput"),
  ],
  edges: [
    e("in.row", "body.y"),
    e("swim.value", "body.x"),
    e("swim.back", "body.flip"),
    e("body.layer", "out.layer"),
  ],
});

export const FISH_SCENE = graphJson({
  groups: [FISH_GROUP],
  nodes: [n("school", "group", { group: "fish", row: 3 }), n("out", "scene")],
  edges: [e("school.layer", "out.layer1")],
});
