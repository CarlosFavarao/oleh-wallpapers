import { assert, describe, expect, it } from "vitest";
import { validateGraph } from "./check-graph";
import { manifestWith } from "./compile-test-helpers";
import { parseGraph } from "./graph";
import {
  e,
  FISH_GROUP,
  FISH_SCENE,
  type GraphJson,
  type GroupJson,
  graphJson,
  groupJson,
  n,
  parsedGraph,
} from "./group-test-helpers";
import { graphRates } from "./rate";

function errorsOf(json: GraphJson) {
  return validateGraph(parsedGraph(json), manifestWith(), []);
}

function parseErrors(json: unknown) {
  const result = parseGraph(json);
  assert(!result.ok, "expected the graph to be rejected");
  return result.error;
}

function withFish(edit: (group: GroupJson) => GroupJson): GraphJson {
  return { ...FISH_SCENE, groups: [edit(FISH_GROUP)] };
}

function passthrough(id: string, uses: string[] = []): GroupJson {
  return groupJson(id, {
    outputs: [{ name: "layer", type: "layer" }],
    nodes: [
      n("in", "groupInput"),
      n("out", "groupOutput"),
      ...uses.map((used) => n(`use-${used}`, "group", { group: used })),
    ],
    edges: uses.slice(0, 1).map((used) => e(`use-${used}.layer`, "out.layer")),
  });
}

function sceneUsing(groups: GroupJson[], used: string): GraphJson {
  return graphJson({
    groups,
    nodes: [n("g", "group", { group: used }), n("out", "scene")],
    edges: [e("g.layer", "out.layer1")],
  });
}

describe("parsing groups", () => {
  it("accepts a graph that defines and uses a group", () => {
    expect(errorsOf(FISH_SCENE)).toEqual([]);
  });

  it("rejects more than 32 groups and repeated group ids", () => {
    const many = Array.from({ length: 33 }, (_, index) => passthrough(`g${index}`));
    expect(parseErrors({ ...FISH_SCENE, groups: many })[0]).toMatchObject({ path: "groups" });
    const twice = parseErrors({ ...FISH_SCENE, groups: [FISH_GROUP, FISH_GROUP] });
    expect(twice[0]).toMatchObject({
      path: "groups.1.id",
      message: expect.stringContaining("more than one group"),
    });
  });

  it("rejects bad group ids, names and port lists, naming the group", () => {
    const bad = (edit: Partial<GroupJson>) =>
      parseErrors({ ...FISH_SCENE, groups: [{ ...FISH_GROUP, ...edit }] })[0];
    expect(bad({ id: "no spaces" })).toMatchObject({ path: "groups.0.id" });
    expect(bad({ name: "" })).toMatchObject({ path: "groups.0.name", groups: ["fish"] });
    expect(bad({ name: "x".repeat(41) })).toMatchObject({ path: "groups.0.name" });
    expect(bad({ outputs: [] })).toMatchObject({ path: "groups.0.outputs" });
    const nine = Array.from({ length: 9 }, (_, index) => ({ name: `o${index}`, type: "number" }));
    expect(bad({ outputs: nine })).toMatchObject({ path: "groups.0.outputs" });
    const seventeen = Array.from({ length: 17 }, (_, index) => ({
      name: `i${index}`,
      type: "number",
    }));
    expect(bad({ inputs: seventeen })).toMatchObject({ path: "groups.0.inputs" });
    expect(bad({ nodes: [] })).toMatchObject({ path: "groups.0.nodes" });
  });

  it("rejects bad port names, repeated names and bad types", () => {
    const bad = (inputs: unknown[]) =>
      parseErrors({ ...FISH_SCENE, groups: [{ ...FISH_GROUP, inputs }] })[0];
    expect(bad([{ name: "1row", type: "number" }])).toMatchObject({
      path: "groups.0.inputs.0.name",
    });
    expect(bad([{ name: "a-b", type: "number" }])).toMatchObject({
      path: "groups.0.inputs.0.name",
    });
    expect(bad([{ name: "row", type: "text" }])).toMatchObject({ path: "groups.0.inputs.0.type" });
    expect(
      bad([
        { name: "row", type: "number" },
        { name: "row", type: "color" },
      ]),
    ).toMatchObject({ path: "groups.0.inputs.1.name" });
  });

  it("checks the default against the port type and forbids it on layers", () => {
    const bad = (input: unknown) =>
      parseErrors({ ...FISH_SCENE, groups: [{ ...FISH_GROUP, inputs: [input] }] })[0];
    expect(bad({ name: "a", type: "number", default: "x" })).toMatchObject({
      path: "groups.0.inputs.0.default",
    });
    expect(bad({ name: "a", type: "color", default: "red" })).toMatchObject({
      path: "groups.0.inputs.0.default",
    });
    expect(bad({ name: "a", type: "char", default: "ab" })).toMatchObject({
      path: "groups.0.inputs.0.default",
    });
    expect(bad({ name: "a", type: "layer", default: 1 })).toMatchObject({
      path: "groups.0.inputs.0.default",
    });
  });

  it("refuses an input named group, which is the id of the group in a group node", () => {
    const error = parseErrors({
      ...FISH_SCENE,
      groups: [{ ...FISH_GROUP, inputs: [{ name: "group", type: "number" }] }],
    })[0];
    expect(error).toMatchObject({ path: "groups.0.inputs.0.name", groups: ["fish"] });
    expect(error?.message).toContain("reserved");
  });

  it("applies the graph rules inside a group and names the node", () => {
    const duplicated = withFish((group) => ({
      ...group,
      nodes: [...group.nodes, n("in", "time")],
    }));
    expect(parseErrors(duplicated)[0]).toMatchObject({
      node: "in",
      path: "groups.0.nodes.4.id",
      groups: ["fish"],
    });
    const dangling = withFish((group) => ({ ...group, edges: [e("nope.value", "out.layer")] }));
    expect(parseErrors(dangling)[0]).toMatchObject({ path: "groups.0.edges.0.from.node" });
  });
});

describe("validating groups", () => {
  it("flags group nodes and groups in a graph of version 1", () => {
    const messages = errorsOf({ ...FISH_SCENE, graphVersion: 1 }).map((error) => error.message);
    expect(messages).toContain("groups need graphVersion 2");
    expect(messages).toContain("group needs graphVersion 2");
  });

  it("flags groupInput and groupOutput outside a group", () => {
    const errors = errorsOf(
      graphJson({ nodes: [n("in", "groupInput"), n("out", "groupOutput"), n("s", "scene")] }),
    );
    expect(errors).toMatchObject([
      { node: "in", path: "nodes.0", message: "groupInput only exists inside a group" },
      { node: "out", path: "nodes.1", message: "groupOutput only exists inside a group" },
    ]);
  });

  it("flags scene and output inside a group", () => {
    const errors = errorsOf(
      withFish((group) => ({
        ...group,
        nodes: [...group.nodes, n("s", "scene"), n("o", "output")],
      })),
    );
    expect(errors).toMatchObject([
      { node: "s", path: "groups.0.nodes.4", groups: ["fish"] },
      { node: "o", path: "groups.0.nodes.5", groups: ["fish"] },
    ]);
  });

  it("requires exactly one groupInput and one groupOutput", () => {
    const twice = errorsOf(
      withFish((group) => ({ ...group, nodes: [...group.nodes, n("in2", "groupInput")] })),
    );
    expect(twice).toMatchObject([
      { node: "in2", message: "is a second groupInput; a group has exactly one" },
    ]);
    const none = errorsOf(
      withFish((group) => ({
        ...group,
        nodes: group.nodes.filter((node) => node.id !== "out"),
        edges: group.edges.slice(0, 3),
      })),
    );
    expect(none).toMatchObject([
      { node: null, path: "groups.0.nodes", message: "needs a groupOutput node", groups: ["fish"] },
    ]);
  });

  it("flags a group id that does not exist and a missing group value", () => {
    const missing = graphJson({
      groups: [FISH_GROUP],
      nodes: [n("g", "group", { group: "ghost" }), n("out", "scene")],
      edges: [e("g.layer", "out.layer1")],
    });
    expect(errorsOf(missing)).toMatchObject([
      { node: "g", path: "nodes.0.values.group", message: expect.stringContaining('"ghost"') },
    ]);
    const unnamed = graphJson({
      groups: [FISH_GROUP],
      nodes: [n("g", "group"), n("out", "scene")],
    });
    expect(errorsOf(unnamed)).toMatchObject([
      { node: "g", port: "group", message: "needs a value for group" },
    ]);
  });

  it("flags a port the group does not have and a port of the wrong type", () => {
    const nope = graphJson({
      groups: [FISH_GROUP],
      nodes: [n("g", "group", { group: "fish" }), n("c", "cell"), n("out", "scene")],
      edges: [e("c.u", "g.nope"), e("g.layer", "out.layer1"), e("g.nothing", "out.layer2")],
    });
    expect(errorsOf(nope)).toMatchObject([
      { node: "g", port: "nope", path: "edges.0.to.port", message: 'group has no input "nope"' },
      { node: "g", port: "nothing", path: "edges.2.from.port" },
    ]);
    const wrongType = graphJson({
      groups: [FISH_GROUP],
      nodes: [n("g", "group", { group: "fish" }), n("c", "color"), n("out", "scene")],
      edges: [e("c.value", "g.row"), e("g.layer", "out.layer1")],
    });
    expect(errorsOf(wrongType)).toMatchObject([
      { node: "g", port: "row", message: "expects number but is connected to color" },
    ]);
  });

  it("checks the values of a group node against the inputs of the group", () => {
    const values = (extra: Record<string, unknown>) =>
      errorsOf(
        graphJson({
          groups: [FISH_GROUP],
          nodes: [n("g", "group", { group: "fish", ...extra }), n("out", "scene")],
          edges: [e("g.layer", "out.layer1")],
        }),
      );
    expect(values({ row: "x" })).toMatchObject([
      { node: "g", port: "row", path: "nodes.0.values.row" },
    ]);
    expect(values({ colour: "#fff" })).toMatchObject([{ node: "g", port: "colour" }]);
  });

  it("flags a group that uses itself, directly and through another group", () => {
    const direct = errorsOf(sceneUsing([passthrough("loop", ["loop"])], "loop"));
    expect(direct).toMatchObject([
      {
        node: "use-loop",
        path: "groups.0.nodes.2.values.group",
        groups: ["loop"],
        message: 'uses the group "loop", which would contain itself',
      },
    ]);
    const indirect = errorsOf(sceneUsing([passthrough("a", ["b"]), passthrough("b", ["a"])], "a"));
    expect(indirect.map((error) => [error.node, error.groups])).toEqual([["use-a", ["a", "b"]]]);
  });

  it("allows groups four levels deep and flags the fifth", () => {
    const chain = (levels: number) =>
      sceneUsing(
        Array.from({ length: levels }, (_, index) =>
          passthrough(`g${index + 1}`, index + 1 < levels ? [`g${index + 2}`] : []),
        ),
        "g1",
      );
    expect(errorsOf(chain(4))).toEqual([]);
    expect(errorsOf(chain(5))).toMatchObject([
      {
        node: "use-g5",
        groups: ["g1", "g2", "g3", "g4"],
        message: "nests groups deeper than 4 levels",
      },
    ]);
  });

  it("allows 2048 nodes after expanding and flags 2049", () => {
    const wide = groupJson("wide", {
      outputs: [{ name: "layer", type: "layer" }],
      nodes: [
        n("in", "groupInput"),
        n("out", "groupOutput"),
        ...Array.from({ length: 127 }, (_, index) => n(`k${index}`, "number")),
      ],
    });
    const uses = Array.from({ length: 16 }, (_, index) =>
      n(`u${index}`, "group", { group: "wide" }),
    );
    const extras = (count: number) =>
      Array.from({ length: count }, (_, index) => n(`x${index}`, "number"));
    const sized = (count: number) =>
      graphJson({ groups: [wide], nodes: [...uses, ...extras(count), n("out", "scene")] });
    expect(errorsOf(sized(15))).toEqual([]);
    expect(errorsOf(sized(16))).toMatchObject([
      { node: null, message: "expands to more than 2048 nodes" },
    ]);
  });

  it("validates a group that nothing uses", () => {
    const wired = graphJson({
      nodes: [n("out", "scene")],
      groups: [
        {
          ...groupJson("idle", {
            outputs: [{ name: "layer", type: "layer" }],
            nodes: [
              n("in", "groupInput"),
              n("t", "time"),
              n("fill", "fill"),
              n("out", "groupOutput"),
            ],
            edges: [e("t.time", "fill.char"), e("fill.layer", "out.layer")],
          }),
        },
      ],
    });
    expect(errorsOf(wired)).toMatchObject([
      {
        node: "fill",
        port: "char",
        path: "groups.0.edges.0.to.port",
        groups: ["idle"],
        message: "expects char but is connected to number",
      },
    ]);
  });
});

describe("rates through groups", () => {
  const tint = groupJson("tint", {
    inputs: [{ name: "y", type: "number" }],
    outputs: [{ name: "value", type: "number" }],
    nodes: [n("in", "groupInput"), n("shift", "add", { b: 1 }), n("out", "groupOutput")],
    edges: [e("in.y", "shift.a"), e("shift.value", "out.value")],
  });

  it("is per cell only for the use whose input gets a per-cell value", () => {
    const errors = errorsOf(
      graphJson({
        groups: [tint],
        nodes: [
          n("cell", "cell"),
          n("time", "time"),
          n("hot", "group", { group: "tint" }),
          n("cold", "group", { group: "tint" }),
          n("a", "text", { text: "A" }),
          n("b", "text", { text: "B" }),
          n("out", "scene"),
        ],
        edges: [
          e("cell.y", "hot.y"),
          e("time.time", "cold.y"),
          e("hot.value", "a.y"),
          e("cold.value", "b.y"),
          e("a.layer", "out.layer1"),
          e("b.layer", "out.layer2"),
        ],
      }),
    );
    expect(errors).toMatchObject([
      {
        node: "a",
        port: "y",
        path: "edges.2.to.port",
        message: expect.stringContaining("one value per frame"),
      },
    ]);
  });

  it("names the instance that failed when a group is used twice", () => {
    const inside = groupJson("inside", {
      inputs: [{ name: "x", type: "number" }],
      outputs: [{ name: "layer", type: "layer" }],
      nodes: [n("in", "groupInput"), n("label", "text", { text: "T" }), n("out", "groupOutput")],
      edges: [e("in.x", "label.x"), e("label.layer", "out.layer")],
    });
    const wrap = groupJson("wrap", {
      inputs: [{ name: "x", type: "number" }],
      outputs: [{ name: "layer", type: "layer" }],
      nodes: [
        n("in", "groupInput"),
        n("deep", "group", { group: "inside" }),
        n("out", "groupOutput"),
      ],
      edges: [e("in.x", "deep.x"), e("deep.layer", "out.layer")],
    });
    const errors = errorsOf(
      graphJson({
        groups: [inside, wrap],
        nodes: [
          n("cell", "cell"),
          n("calm", "group", { group: "wrap", x: 1 }),
          n("busy", "group", { group: "wrap" }),
          n("out", "scene"),
        ],
        edges: [
          e("cell.x", "busy.x"),
          e("calm.layer", "out.layer1"),
          e("busy.layer", "out.layer2"),
        ],
      }),
    );
    expect(errors).toMatchObject([
      {
        node: "label",
        port: "x",
        path: "groups.0.edges.0.to.port",
        groups: ["wrap", "inside"],
        instances: ["busy", "deep"],
      },
    ]);
    expect(errors).toHaveLength(1);
  });

  it("gives graphRates the rate of the ports of group nodes at the top", () => {
    const graph = parsedGraph(
      graphJson({
        groups: [tint, FISH_GROUP],
        nodes: [
          n("cell", "cell"),
          n("time", "time"),
          n("hot", "group", { group: "tint" }),
          n("cold", "group", { group: "tint" }),
          n("loose", "group", { group: "tint" }),
          n("school", "group", { group: "fish" }),
        ],
        edges: [e("cell.y", "hot.y"), e("time.time", "cold.y")],
      }),
    );
    const rates = graphRates(graph);
    expect(rates("hot", "value")).toBe("cell");
    expect(rates("cold", "value")).toBe("frame");
    expect(rates("loose", "value")).toBe("frame");
    expect(rates("school", "layer")).toBe("none");
    expect(rates("cell", "y")).toBe("cell");
  });

  it("answers frame for an unknown node and for a loop through groups", () => {
    const pass = groupJson("pass", {
      inputs: [{ name: "x", type: "number" }],
      outputs: [{ name: "y", type: "number" }],
      nodes: [n("in", "groupInput"), n("out", "groupOutput")],
      edges: [e("in.x", "out.y")],
    });
    const graph = parsedGraph(
      graphJson({
        groups: [pass],
        nodes: [n("a", "group", { group: "pass" }), n("b", "group", { group: "pass" })],
        edges: [e("a.y", "b.x"), e("b.y", "a.x")],
      }),
    );
    const rates = graphRates(graph);
    expect(rates("a", "y")).toBe("frame");
    expect(rates("ghost", "y")).toBe("frame");
  });

  it("keeps the rates of the nodes that expanded when another group node is broken", () => {
    const graph = parsedGraph(
      graphJson({
        groups: [tint],
        nodes: [
          n("cell", "cell"),
          n("hot", "group", { group: "tint" }),
          n("broken", "group", { group: "ghost" }),
        ],
        edges: [e("cell.y", "hot.y")],
      }),
    );
    expect(graphRates(graph)("hot", "value")).toBe("cell");
  });

  it("names the group and the node when the wrong rate is inside the group", () => {
    const inside = groupJson("inside", {
      outputs: [{ name: "layer", type: "layer" }],
      nodes: [
        n("in", "groupInput"),
        n("cell", "cell"),
        n("label", "text", { text: "T" }),
        n("out", "groupOutput"),
      ],
      edges: [e("cell.x", "label.x"), e("label.layer", "out.layer")],
    });
    expect(errorsOf(sceneUsing([inside], "inside"))).toMatchObject([
      {
        node: "label",
        port: "x",
        path: "groups.0.edges.0.to.port",
        groups: ["inside"],
        message: expect.stringContaining("one value per frame"),
      },
    ]);
  });
});
