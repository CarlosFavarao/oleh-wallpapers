import { describe, expect, it } from "vitest";
import { validateGraph } from "./check-graph";
import { compileGraph } from "./compile-graph";
import { manifestWith } from "./compile-test-helpers";
import { MAX_GRAPH_ERRORS } from "./graph";
import { e, type GroupJson, graphJson, groupJson, n, parsedGraph } from "./group-test-helpers";
import { graphRates } from "./rate";

const TIME_LIMIT_MS = 1500;

function fanOut(levels: number, uses: number, wires: number): GroupJson[] {
  return Array.from({ length: levels }, (_, level) => {
    const last = level === levels - 1;
    const nodes = [
      n("i", "groupInput"),
      n("o", "groupOutput"),
      ...Array.from({ length: uses }, (_, use) =>
        last ? n(`${use}`, "add") : n(`${use}`, "group", { group: `${level + 1}` }),
      ),
    ];
    const edges = Array.from({ length: wires }, (_, wire) =>
      e("i.x", `${wire % uses}${last ? ".a" : ".x"}`),
    );
    return {
      ...groupJson(`${level}`, {
        inputs: [{ name: "x", type: "number" }],
        outputs: [{ name: "y", type: "number" }],
        nodes,
        edges,
      }),
    };
  });
}

function timed<T>(run: () => T): { value: T; ms: number } {
  const start = performance.now();
  const value = run();
  return { value, ms: performance.now() - start };
}

function chained(inner: GroupJson, outerUses: number, topUses: number) {
  const outer = groupJson("g", {
    inputs: [{ name: "i", type: "number" }],
    outputs: [{ name: "o", type: "number" }],
    nodes: [
      n("in", "groupInput"),
      n("out", "groupOutput"),
      ...Array.from({ length: outerUses }, (_, use) => n(`u${use}`, "group", { group: "h" })),
    ],
    edges: [
      e("in.i", "u0.i"),
      ...Array.from({ length: outerUses - 1 }, (_, use) => e(`u${use}.o`, `u${use + 1}.i`)),
      e(`u${outerUses - 1}.o`, "out.o"),
    ],
  });
  return graphJson({
    groups: [inner, outer],
    nodes: [
      n("c", "cell"),
      n("r", "ramp"),
      n("o", "output"),
      ...Array.from({ length: topUses }, (_, use) => n(`t${use}`, "group", { group: "g" })),
    ],
    edges: [
      e("c.u", "t0.i"),
      e(`t${topUses - 1}.o`, "r.t"),
      e("r.value", "o.char"),
      ...Array.from({ length: topUses - 1 }, (_, use) => e(`t${use}.o`, `t${use + 1}.i`)),
    ],
  });
}

describe("group expansion limits", () => {
  it("resolves a long chain of passthrough groups in linear time", () => {
    const passthrough = groupJson("h", {
      inputs: [{ name: "i", type: "number" }],
      outputs: [{ name: "o", type: "number" }],
      nodes: [n("in", "groupInput"), n("a", "mix"), n("out", "groupOutput")],
      edges: [e("in.i", "out.o"), e("in.i", "a.a"), e("in.i", "a.b"), e("in.i", "a.t")],
    });
    const graph = parsedGraph(chained(passthrough, 254, 8));
    const validated = timed(() => validateGraph(graph, manifestWith()));
    expect(validated.value).toEqual([]);
    expect(validated.ms).toBeLessThan(TIME_LIMIT_MS);
    const compiled = timed(() => compileGraph(graph, manifestWith()));
    expect(compiled.value.ok).toBe(true);
    expect(compiled.ms).toBeLessThan(TIME_LIMIT_MS);
    const rates = timed(() => graphRates(graph)("t7", "o"));
    expect(rates.value).toBe("cell");
    expect(rates.ms).toBeLessThan(TIME_LIMIT_MS);
  });

  it("keeps one edge per input when a group repeats the same wire many times", () => {
    const repeated = groupJson("h", {
      inputs: [{ name: "i", type: "number" }],
      outputs: [{ name: "o", type: "number" }],
      nodes: [n("in", "groupInput"), n("a", "add"), n("out", "groupOutput")],
      edges: [e("in.i", "out.o"), ...Array.from({ length: 1000 }, () => e("in.i", "a.a"))],
    });
    const graph = parsedGraph(chained(repeated, 254, 8));
    const validated = timed(() => validateGraph(graph, manifestWith()));
    expect(validated.ms).toBeLessThan(TIME_LIMIT_MS);
    expect(validated.value.length).toBeLessThanOrEqual(MAX_GRAPH_ERRORS);
    expect(validated.value[0]?.message).toBe("already has a connection; an input takes only one");
    const compiled = timed(() => compileGraph(graph, manifestWith()));
    expect(compiled.ms).toBeLessThan(TIME_LIMIT_MS);
    expect(compiled.value.ok).toBe(false);
  });

  it.each([
    [4, 200, 800],
    [8, 150, 300],
    [32, 40, 120],
  ])("validates and compiles a graph of %i levels of %i uses quickly", (levels, uses, wires) => {
    const graph = parsedGraph(
      graphJson({
        groups: fanOut(levels, uses, wires),
        nodes: [n("u", "group", { group: "0" }), n("o", "output")],
      }),
    );
    const validated = timed(() => validateGraph(graph, manifestWith()));
    expect(validated.ms).toBeLessThan(TIME_LIMIT_MS);
    expect(validated.value.length).toBeLessThanOrEqual(MAX_GRAPH_ERRORS);
    const compiled = timed(() => compileGraph(graph, manifestWith()));
    expect(compiled.ms).toBeLessThan(TIME_LIMIT_MS);
    expect(compiled.value.ok).toBe(false);
  });

  it("stays fast when 250 uses of a group fan out into the next groups", () => {
    const graph = parsedGraph(
      graphJson({
        groups: fanOut(32, 254, 1024),
        nodes: [
          ...Array.from({ length: 250 }, (_, use) => n(`t${use}`, "group", { group: "0" })),
          n("o", "output"),
        ],
      }),
    );
    const validated = timed(() => validateGraph(graph, manifestWith()));
    expect(validated.ms).toBeLessThan(TIME_LIMIT_MS);
    expect(validated.value.length).toBeLessThanOrEqual(MAX_GRAPH_ERRORS);
    expect(new Set(validated.value.map((error) => JSON.stringify(error))).size).toBe(
      validated.value.length,
    );
  });

  it("counts group uses on their own, with a message about uses", () => {
    const empty = groupJson("empty", {
      outputs: [{ name: "y", type: "number" }],
      nodes: [n("in", "groupInput"), n("out", "groupOutput")],
    });
    const holder = groupJson("holder", {
      outputs: [{ name: "y", type: "number" }],
      nodes: [
        n("in", "groupInput"),
        n("out", "groupOutput"),
        ...Array.from({ length: 254 }, (_, use) => n(`e${use}`, "group", { group: "empty" })),
      ],
    });
    const graph = parsedGraph(
      graphJson({
        groups: [empty, holder],
        nodes: [
          ...Array.from({ length: 10 }, (_, use) => n(`h${use}`, "group", { group: "holder" })),
          n("o", "output"),
        ],
      }),
    );
    const { value, ms } = timed(() => validateGraph(graph, manifestWith()));
    expect(ms).toBeLessThan(TIME_LIMIT_MS);
    expect(value).toMatchObject([{ message: "uses groups more than 2048 times" }]);
  });

  it("does not count a loose group input as a node of the expanded graph", () => {
    const wide = groupJson("wide", {
      outputs: [{ name: "layer", type: "layer" }],
      nodes: [
        n("in", "groupInput"),
        n("out", "groupOutput"),
        ...Array.from({ length: 127 }, (_, index) => n(`k${index}`, "number")),
      ],
    });
    const pass = groupJson("pass", {
      inputs: [{ name: "x", type: "number", default: 3 }],
      outputs: [{ name: "y", type: "number" }],
      nodes: [n("in", "groupInput"), n("out", "groupOutput")],
      edges: [e("in.x", "out.y")],
    });
    const graph = parsedGraph(
      graphJson({
        groups: [wide, pass],
        nodes: [
          ...Array.from({ length: 16 }, (_, index) => n(`u${index}`, "group", { group: "wide" })),
          n("p", "group", { group: "pass" }),
          n("sum", "add"),
          ...Array.from({ length: 14 }, (_, index) => n(`x${index}`, "number")),
          n("out", "scene"),
        ],
        edges: [e("p.y", "sum.a")],
      }),
    );
    expect(validateGraph(graph, manifestWith())).toEqual([]);
  });
});
