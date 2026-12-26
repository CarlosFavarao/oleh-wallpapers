import { assert, describe, expect, it } from "vitest";
import { parseManifest } from "../manifest/manifest";
import { validateGraph } from "./check-graph";
import { compileGraph } from "./compile-graph";
import { parseGraph } from "./graph";

const MUTATIONS = 10000;

function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    return (state >>> 0) / 4294967296;
  };
}

const origin = { x: 0, y: 0 };

const TAIL = {
  id: "tail",
  name: "Tail",
  inputs: [
    { name: "x", type: "number", default: 4 },
    { name: "tint", type: "color" },
  ],
  outputs: [{ name: "layer", type: "layer" }],
  nodes: [
    { id: "in", type: "groupInput", position: origin },
    { id: "art", type: "spriteLayer", position: origin, values: { sprite: "fish" } },
    { id: "out", type: "groupOutput", position: origin },
  ],
  edges: [
    { from: { node: "in", port: "x" }, to: { node: "art", port: "x" } },
    { from: { node: "in", port: "tint" }, to: { node: "art", port: "tint" } },
    { from: { node: "art", port: "layer" }, to: { node: "out", port: "layer" } },
  ],
};

const PAIR = {
  id: "pair",
  name: "Pair",
  inputs: [{ name: "x", type: "number" }],
  outputs: [{ name: "layer", type: "layer" }],
  nodes: [
    { id: "in", type: "groupInput", position: origin },
    { id: "first", type: "group", position: origin, values: { group: "tail", x: 2 } },
    { id: "second", type: "group", position: origin, values: { group: "tail" } },
    { id: "both", type: "stack", position: origin },
    { id: "out", type: "groupOutput", position: origin },
  ],
  edges: [
    { from: { node: "in", port: "x" }, to: { node: "second", port: "x" } },
    { from: { node: "first", port: "layer" }, to: { node: "both", port: "a" } },
    { from: { node: "second", port: "layer" }, to: { node: "both", port: "b" } },
    { from: { node: "both", port: "layer" }, to: { node: "out", port: "layer" } },
  ],
};

const BASE = {
  graphVersion: 2,
  groups: [TAIL, PAIR],
  nodes: [
    { id: "cell", type: "cell", position: origin },
    { id: "time", type: "time", position: origin },
    { id: "swim", type: "pingpong", position: origin, values: {} },
    { id: "bg", type: "fill", position: origin, values: { char: "." } },
    { id: "fish", type: "spriteLayer", position: origin, values: { sprite: "fish" } },
    { id: "rain", type: "particles", position: origin, values: { kind: "fall", count: 40 } },
    { id: "label", type: "text", position: origin, values: { text: "hello" } },
    { id: "art", type: "sprite", position: origin, values: { art: "><>" } },
    { id: "both", type: "stack", position: origin },
    { id: "drift", type: "wander", position: origin, values: { seed: 3 } },
    { id: "duo", type: "group", position: origin, values: { group: "pair" } },
    { id: "out", type: "scene", position: origin },
  ],
  edges: [
    { from: { node: "swim", port: "value" }, to: { node: "fish", port: "x" } },
    { from: { node: "swim", port: "back" }, to: { node: "fish", port: "flip" } },
    { from: { node: "cell", port: "cols" }, to: { node: "rain", port: "speed" } },
    { from: { node: "cell", port: "rows" }, to: { node: "label", port: "y" } },
    { from: { node: "cell", port: "u" }, to: { node: "bg", port: "mask" } },
    { from: { node: "art", port: "mask" }, to: { node: "bg", port: "fg" } },
    { from: { node: "drift", port: "y" }, to: { node: "fish", port: "y" } },
    { from: { node: "bg", port: "layer" }, to: { node: "both", port: "a" } },
    { from: { node: "rain", port: "layer" }, to: { node: "both", port: "b" } },
    { from: { node: "both", port: "layer" }, to: { node: "out", port: "layer1" } },
    { from: { node: "fish", port: "layer" }, to: { node: "out", port: "layer2" } },
    { from: { node: "label", port: "layer" }, to: { node: "out", port: "layer3" } },
    { from: { node: "swim", port: "value" }, to: { node: "duo", port: "x" } },
    { from: { node: "duo", port: "layer" }, to: { node: "out", port: "layer4" } },
  ],
};

const NODE_IDS = [...BASE.nodes, ...TAIL.nodes, ...PAIR.nodes].map((node) => node.id);
const NODE_TYPES = [
  ...new Set(BASE.nodes.map((node) => node.type)),
  "output",
  "add",
  "hsl",
  "groupInput",
  "groupOutput",
];
const PORTS = [
  "u",
  "v",
  "x",
  "y",
  "cols",
  "rows",
  "value",
  "back",
  "mask",
  "char",
  "layer",
  "layer1",
  "tint",
  "layer",
  "flip",
  "a",
  "nope",
];

const JUNK: readonly unknown[] = [
  null,
  0,
  1,
  2,
  -1,
  1.5,
  2001,
  Number.NaN,
  Number.POSITIVE_INFINITY,
  "",
  "u",
  "x",
  "layer",
  "fish",
  "scene",
  "x".repeat(300),
  "__proto__",
  [],
  [null],
  {},
  { a: 1 },
  true,
];

const DIRECTED: Readonly<Record<string, readonly unknown[]>> = {
  port: PORTS,
  node: NODE_IDS,
  type: NODE_TYPES,
  graphVersion: [1, 2, 3],
  group: ["tail", "pair", "ghost", "fish"],
};

type Path = (string | number)[];
type Container = Record<string | number, unknown>;

function collectPaths(value: unknown, path: Path = []): Path[] {
  if (typeof value !== "object" || value === null) return [path];
  const keys = Array.isArray(value) ? value.map((_, index) => index) : Object.keys(value);
  return [path, ...keys.flatMap((key) => collectPaths((value as Container)[key], [...path, key]))];
}

function pick<T>(items: readonly T[], next: () => number): T {
  return items[Math.floor(next() * items.length)] as T;
}

function mutate(base: unknown, next: () => number): unknown {
  const copy = structuredClone(base) as Container;
  const paths = collectPaths(copy).filter((path) => path.length > 0);
  const path = pick(paths, next);
  const parent = path.slice(0, -1).reduce((target, key) => target[key] as Container, copy);
  const key = path[path.length - 1] as string | number;
  const roll = next();
  const directed = DIRECTED[String(key)];
  if (roll < 0.15) {
    if (Array.isArray(parent) && typeof key === "number") parent.splice(key, 1);
    else delete parent[key];
  } else if (directed && roll < 0.8) {
    parent[key] = pick(directed, next);
  } else if (roll < 0.95) {
    parent[key] = pick(JUNK, next);
  } else {
    parent[`extra${Math.floor(next() * 4)}`] = pick(JUNK, next);
  }
  return copy;
}

const KINDS = {
  type: "expects",
  rate: "depends on the cell",
  version: "needs graphVersion 2",
  terminals: "not both",
  recursion: "would contain itself",
  groupNodes: "only exists inside a group",
} as const;

describe("scene graph mutation fuzz", () => {
  it("starts from a valid graph that uses nested groups and compiles", () => {
    const manifest = parseManifest({
      apiVersion: 1,
      id: "demo",
      name: "Demo",
      version: "1.0.0",
      author: "Me",
    });
    assert(manifest.ok, "manifest must parse");
    const graph = parseGraph({
      ...BASE,
      edges: BASE.edges.filter((edge) => edge.to.port !== "fg"),
    });
    assert(graph.ok, "the base graph must parse");
    expect(validateGraph(graph.value, manifest.value, ["fish"])).toEqual([]);
    expect(compileGraph(graph.value, manifest.value, ["fish"]).ok).toBe(true);
  });

  it(`parses, validates and compiles ${MUTATIONS} mutated graphs without throwing`, () => {
    const manifest = parseManifest({
      apiVersion: 1,
      id: "demo",
      name: "Demo",
      version: "1.0.0",
      author: "Me",
    });
    assert(manifest.ok, "manifest must parse");
    const next = random(20261226);
    const seen = new Set<string>();
    let parsedCount = 0;
    let insideGroup = false;
    for (let i = 0; i < MUTATIONS; i++) {
      let json = mutate(BASE, next);
      if (next() < 0.4) json = mutate(json, next);
      const result = parseGraph(json);
      if (!result.ok) continue;
      parsedCount += 1;
      for (const error of validateGraph(result.value, manifest.value, ["fish"])) {
        if (error.groups) insideGroup = true;
        for (const [kind, fragment] of Object.entries(KINDS)) {
          if (error.message.includes(fragment)) seen.add(kind);
        }
      }
      compileGraph(result.value, manifest.value, ["fish"]);
    }
    expect(parsedCount).toBeGreaterThan(MUTATIONS / 10);
    expect(insideGroup).toBe(true);
    expect([...seen].sort()).toEqual(Object.keys(KINDS).sort());
  }, 60_000);
});
