import { assert, describe, expect, it } from "vitest";
import { parseManifest } from "../manifest/manifest";
import { compileGraph } from "./compile-graph";
import { parseGraph } from "./graph";
import { validateGraph } from "./validate";

const MUTATIONS = 10000;

function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    return (state >>> 0) / 4294967296;
  };
}

const origin = { x: 0, y: 0 };

const BASE = {
  graphVersion: 2,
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
  ],
};

const NODE_IDS = BASE.nodes.map((node) => node.id);
const NODE_TYPES = [...new Set(BASE.nodes.map((node) => node.type)), "output", "add", "hsl"];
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
} as const;

describe("scene graph mutation fuzz", () => {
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
    for (let i = 0; i < MUTATIONS; i++) {
      let json = mutate(BASE, next);
      if (next() < 0.4) json = mutate(json, next);
      const result = parseGraph(json);
      if (!result.ok) continue;
      parsedCount += 1;
      for (const error of validateGraph(result.value, manifest.value, ["fish"])) {
        for (const [kind, fragment] of Object.entries(KINDS)) {
          if (error.message.includes(fragment)) seen.add(kind);
        }
      }
      compileGraph(result.value, manifest.value, ["fish"]);
    }
    expect(parsedCount).toBeGreaterThan(MUTATIONS / 10);
    expect([...seen].sort()).toEqual(Object.keys(KINDS).sort());
  }, 60_000);
});
