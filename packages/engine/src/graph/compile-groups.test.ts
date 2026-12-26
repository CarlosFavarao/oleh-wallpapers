import { assert, describe, expect, it } from "vitest";
import { compileGraph } from "./compile-graph";
import { manifestWith } from "./compile-test-helpers";
import {
  type EdgeJson,
  e,
  FISH_SCENE,
  graphJson,
  groupJson,
  type NodeJson,
  n,
  parsedGraph,
} from "./group-test-helpers";

const RIPPLE = groupJson("ripple", {
  inputs: [{ name: "amp", type: "number", default: 2 }],
  outputs: [{ name: "v", type: "number" }],
  nodes: [n("in", "groupInput"), n("mul", "multiply", { b: 3 }), n("out", "groupOutput")],
  edges: [e("in.amp", "mul.a"), e("mul.value", "out.v")],
});

const SCHOOL = groupJson("school", {
  inputs: [
    { name: "row", type: "number", default: 10 },
    { name: "tint", type: "color", default: "#ff8800" },
    { name: "tag", type: "char", default: "~" },
  ],
  outputs: [{ name: "layer", type: "layer" }],
  nodes: [
    n("in", "groupInput"),
    n("swim", "pingpong", { from: 0, to: 60 }),
    n("r", "group", { group: "ripple" }),
    n("cell", "cell"),
    n("bg", "fill"),
    n("body", "spriteLayer", { art: "><>" }),
    n("both", "stack"),
    n("out", "groupOutput"),
  ],
  edges: [
    e("in.row", "r.amp"),
    e("r.v", "swim.period"),
    e("in.row", "body.y"),
    e("swim.value", "body.x"),
    e("swim.back", "body.flip"),
    e("in.tint", "body.tint"),
    e("in.tag", "bg.char"),
    e("cell.u", "bg.mask"),
    e("bg.layer", "both.a"),
    e("body.layer", "both.b"),
    e("both.layer", "out.layer"),
  ],
});

const GROUPED = graphJson({
  groups: [RIPPLE, SCHOOL],
  nodes: [
    n("time", "time"),
    n("c", "color", { value: "#3366cc" }),
    n("f1", "group", { group: "school" }),
    n("f2", "group", { group: "school", row: 5, tag: "#" }),
    n("f3", "group", { group: "school" }),
    n("out", "scene"),
  ],
  edges: [
    e("time.time", "f1.row"),
    e("c.value", "f2.tint"),
    e("f1.layer", "out.layer1"),
    e("f2.layer", "out.layer2"),
    e("f3.layer", "out.layer3"),
  ],
});

type Source = { readonly ref: string } | { readonly value: number | string };

function fed(source: Source, port: string, to: string, edges: EdgeJson[]) {
  if ("ref" in source) {
    edges.push(e(source.ref, `${to}.${port}`));
    return {};
  }
  return { [port]: source.value };
}

function copyOf(name: string, inputs: Record<"row" | "tint" | "tag", Source>, slot: number) {
  const id = (inner: string) => `${name}_${inner}`;
  const edges: EdgeJson[] = [];
  const nodes: NodeJson[] = [
    n(id("swim"), "pingpong", { from: 0, to: 60 }),
    n(id("mul"), "multiply", { b: 3, ...fed(inputs.row, "a", id("mul"), edges) }),
    n(id("cell"), "cell"),
    n(id("bg"), "fill", fed(inputs.tag, "char", id("bg"), edges)),
    n(id("body"), "spriteLayer", {
      art: "><>",
      ...fed(inputs.row, "y", id("body"), edges),
      ...fed(inputs.tint, "tint", id("body"), edges),
    }),
    n(id("both"), "stack"),
  ];
  edges.push(
    e(`${id("mul")}.value`, `${id("swim")}.period`),
    e(`${id("swim")}.value`, `${id("body")}.x`),
    e(`${id("swim")}.back`, `${id("body")}.flip`),
    e(`${id("cell")}.u`, `${id("bg")}.mask`),
    e(`${id("bg")}.layer`, `${id("both")}.a`),
    e(`${id("body")}.layer`, `${id("both")}.b`),
    e(`${id("both")}.layer`, `out.layer${slot}`),
  );
  return { nodes, edges };
}

function handCopied() {
  const first = copyOf(
    "f1",
    { row: { ref: "time.time" }, tint: { value: "#ff8800" }, tag: { value: "~" } },
    1,
  );
  const second = copyOf(
    "f2",
    { row: { value: 5 }, tint: { ref: "c.value" }, tag: { value: "#" } },
    2,
  );
  const third = copyOf(
    "f3",
    { row: { value: 10 }, tint: { value: "#ff8800" }, tag: { value: "~" } },
    3,
  );
  return graphJson({
    nodes: [
      n("time", "time"),
      n("c", "color", { value: "#3366cc" }),
      ...first.nodes,
      ...second.nodes,
      ...third.nodes,
      n("out", "scene"),
    ],
    edges: [...first.edges, ...second.edges, ...third.edges],
  });
}

function compiled(json: unknown): string {
  const result = compileGraph(parsedGraph(json), manifestWith(), []);
  assert(result.ok, `the graph must compile: ${JSON.stringify(!result.ok && result.error)}`);
  return result.value;
}

describe("compiling groups", () => {
  it("gives the main.js of the same graph with the nodes copied in place", () => {
    const code = compiled(GROUPED);
    expect(code).toContain("export function frame(");
    expect(code).toBe(compiled(handCopied()));
  });

  it("gives the same main.js every time", () => {
    expect(compiled(GROUPED)).toBe(compiled(structuredClone(GROUPED)));
  });

  it("matches a graph without groups when a group is not used", () => {
    const plain = graphJson({ nodes: FISH_SCENE.nodes.slice(1), edges: [] });
    const unused = { ...plain, groups: FISH_SCENE.groups };
    expect(compiled(unused)).toBe(compiled(plain));
  });

  it("refuses a graph with a group error without producing code", () => {
    const broken = { ...GROUPED, nodes: [...GROUPED.nodes, n("loose", "groupInput")] };
    const result = compileGraph(parsedGraph(broken), manifestWith(), []);
    expect(result.ok).toBe(false);
  });
});
