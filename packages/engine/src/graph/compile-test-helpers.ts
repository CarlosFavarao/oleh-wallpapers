import { assert } from "vitest";
import { type Manifest, parseManifest } from "../manifest/manifest";
import { hsl, rgb } from "../runtime/context";
import type { CellInfo, WallpaperContext } from "../runtime/wallpaper-types";
import { NODE_CATALOG, type NodeType } from "./catalog";
import { compileGraph } from "./compile-graph";
import { type Graph, parseGraph } from "./graph";

export type NodeEntry = readonly [type: NodeType, values?: Record<string, unknown>];
export type Wire = readonly [from: string, to: string];
export type MainFunction = (cell: CellInfo, ctx: WallpaperContext) => unknown;

export function manifestWith(params: Record<string, unknown> = {}): Manifest {
  const result = parseManifest({
    apiVersion: 1,
    id: "demo",
    name: "Demo",
    version: "1.0.0",
    author: "Me",
    params,
  });
  assert(result.ok, "the manifest must parse");
  return result.value;
}

export const DEMO_PARAMS = {
  speed: { type: "number", label: "Speed", min: 0, max: 10, default: 2 },
  flag: { type: "boolean", label: "Flag", default: true },
  tint: { type: "color", label: "Tint", default: "#336699" },
  mode: { type: "select", label: "Mode", options: ["a", "b", "c"], default: "b" },
};

function split(ref: string): [string, string] {
  const [node = "", port = ""] = ref.split(".");
  return [node, port];
}

export function buildGraph(
  nodes: Record<string, NodeEntry>,
  wires: readonly Wire[],
  graphVersion: 1 | 2 = 1,
): Graph {
  const result = parseGraph({
    graphVersion,
    nodes: Object.entries(nodes).map(([id, [type, values]], index) => ({
      id,
      type,
      position: { x: index, y: 0 },
      ...(values ? { values } : {}),
    })),
    edges: wires.map(([from, to]) => {
      const [fromNode, fromPort] = split(from);
      const [toNode, toPort] = split(to);
      return { from: { node: fromNode, port: fromPort }, to: { node: toNode, port: toPort } };
    }),
  });
  assert(result.ok, `the graph must parse: ${JSON.stringify(!result.ok && result.error)}`);
  return result.value;
}

export function compileOrThrow(graph: Graph, manifest: Manifest = manifestWith()): string {
  const result = compileGraph(graph, manifest);
  assert(result.ok, `the graph must compile: ${JSON.stringify(!result.ok && result.error)}`);
  return result.value;
}

const importModule = new Function("url", "return import(url)") as (url: string) => Promise<unknown>;

export async function loadExport(code: string, name: "main" | "frame"): Promise<unknown> {
  const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
  try {
    const exports = await importModule(url);
    assert(typeof exports === "object" && exports !== null && name in exports);
    const value = (exports as Record<string, unknown>)[name];
    assert(typeof value === "function");
    return value;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function loadMain(code: string): Promise<MainFunction> {
  return (await loadExport(code, "main")) as MainFunction;
}

export function makeCell(overrides: Partial<CellInfo> = {}): CellInfo {
  return { x: 0, y: 0, u: 0, v: 0, index: 0, ...overrides };
}

export function makeContext(overrides: Partial<WallpaperContext> = {}): WallpaperContext {
  return {
    time: 0,
    dt: 0.03,
    frame: 0,
    cols: 80,
    rows: 40,
    aspect: 0.5,
    params: { speed: 2, flag: true, tint: 0x336699, mode: "b" },
    random: Math.random,
    rgb,
    hsl,
    input: {},
    sprites: {},
    ...overrides,
  };
}

const RETURN_STATEMENT = /^ {2}return \{.*\};\n\}\n$/m;

export function probeModule(code: string, identifier: string): string {
  assert(RETURN_STATEMENT.test(code), "the module must end with the return of main");
  return code.replace(RETURN_STATEMENT, `  return ${identifier};\n}\n`);
}

export type Evaluation = {
  port?: string;
  cell?: Partial<CellInfo>;
  context?: Partial<WallpaperContext>;
  manifest?: Manifest;
};

export async function evaluateNode(
  type: NodeType,
  values: Record<string, unknown>,
  { port = "value", cell, context, manifest }: Evaluation = {},
): Promise<unknown> {
  const outputType = NODE_CATALOG[type].outputs.find((entry) => entry.name === port)?.type;
  const nodes: Record<string, NodeEntry> = { subject: [type, values] };
  const wires: Wire[] = [];
  if (outputType === "number") {
    nodes.ramp = ["ramp"];
    nodes.out = ["output"];
    wires.push([`subject.${port}`, "ramp.t"], ["ramp.value", "out.char"]);
  } else {
    nodes.out = ["output"];
    wires.push([`subject.${port}`, `out.${outputType === "color" ? "fg" : "char"}`]);
  }
  const code = probeModule(compileOrThrow(buildGraph(nodes, wires), manifest), `n0_${port}`);
  const main = await loadMain(code);
  return main(makeCell(cell), makeContext(context));
}

export async function runGraph(
  graph: Graph,
  { cell, context, manifest }: Evaluation = {},
): Promise<unknown> {
  const main = await loadMain(compileOrThrow(graph, manifest));
  return main(makeCell(cell), makeContext(context));
}

export async function probeGraph(
  graph: Graph,
  identifier: string,
  { cell, context, manifest }: Evaluation = {},
): Promise<unknown> {
  const main = await loadMain(probeModule(compileOrThrow(graph, manifest), identifier));
  return main(makeCell(cell), makeContext(context));
}

export type NonFiniteReading = { actual: unknown[]; expected: unknown };

export async function readNonFiniteInput(
  type: NodeType,
  values: Record<string, unknown>,
  input: string,
  port = "value",
  cell: Partial<CellInfo> = {},
): Promise<NonFiniteReading> {
  const outputType = NODE_CATALOG[type].outputs.find((entry) => entry.name === port)?.type;
  const target = outputType === "color" ? "fg" : "char";
  const sources: Record<string, NodeEntry> = {
    big: ["multiply", { a: 1e308, b: 10 }],
    negativeBig: ["multiply", { a: 1e308, b: -10 }],
    notANumber: ["add"],
  };
  const sourceWires: Wire[] = [
    ["big.value", "notANumber.a"],
    ["negativeBig.value", "notANumber.b"],
  ];
  const actual: unknown[] = [];
  for (const source of ["notANumber", "big", "negativeBig"]) {
    const graph = buildGraph({ ...sources, subject: [type, values], out: ["output"] }, [
      ...sourceWires,
      [`${source}.value`, `subject.${input}`],
      [`subject.${port}`, `out.${target}`],
    ]);
    actual.push(await runGraph(graph, { cell }));
  }
  const zeroGraph = buildGraph({ subject: [type, { ...values, [input]: 0 }], out: ["output"] }, [
    [`subject.${port}`, `out.${target}`],
  ]);
  return { actual, expected: await runGraph(zeroGraph, { cell }) };
}
