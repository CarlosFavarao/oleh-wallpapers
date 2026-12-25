import type { Manifest } from "../manifest/manifest";
import type { GradientStop, GraphNode } from "./graph";

export type PortType = "number" | "color" | "char";

export const NODE_TYPES = [
  "cell",
  "time",
  "param",
  "number",
  "color",
  "char",
  "add",
  "subtract",
  "multiply",
  "divide",
  "mod",
  "power",
  "sqrt",
  "sin",
  "cos",
  "abs",
  "floor",
  "fract",
  "min",
  "max",
  "clamp",
  "mix",
  "step",
  "smoothstep",
  "remap",
  "distance",
  "noise",
  "hsl",
  "rgb",
  "mixColor",
  "gradient",
  "ramp",
  "sprite",
  "switchNumber",
  "switchColor",
  "switchChar",
  "output",
] as const;

export type NodeType = (typeof NODE_TYPES)[number];

export type InputSpec = {
  readonly name: string;
  readonly label: string;
  readonly type: PortType;
  readonly default: number | string | null;
};

export type ValueSpec =
  | {
      readonly kind: "number";
      readonly name: string;
      readonly label: string;
      readonly default: number;
    }
  | {
      readonly kind: "color";
      readonly name: string;
      readonly label: string;
      readonly default: string;
    }
  | {
      readonly kind: "char";
      readonly name: string;
      readonly label: string;
      readonly default: string;
    }
  | {
      readonly kind: "text";
      readonly name: string;
      readonly label: string;
      readonly default: string;
      readonly minCodePoints: number;
      readonly maxCodePoints: number;
      readonly maxLines: number;
    }
  | { readonly kind: "param"; readonly name: "name"; readonly label: string }
  | {
      readonly kind: "stops";
      readonly name: "stops";
      readonly label: string;
      readonly default: readonly GradientStop[];
    };

export type OutputSpec = {
  readonly name: string;
  readonly label: string;
  readonly type: PortType | "param";
};

export type NodeCategory = "source" | "math" | "color" | "char";

export type NodeSpec = {
  readonly type: NodeType;
  readonly label: string;
  readonly category: NodeCategory;
  readonly inputs: readonly InputSpec[];
  readonly values: readonly ValueSpec[];
  readonly outputs: readonly OutputSpec[];
};

const ACRONYMS = new Set(["hsl", "rgb"]);

function labelOf(name: string): string {
  const words = name
    .replace(/([A-Z])/g, " $1")
    .replace(/(\D)(\d)/g, "$1 $2")
    .toLowerCase();
  if (ACRONYMS.has(words)) return words.toUpperCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function number(name: string, fallback: number): InputSpec {
  return { name, label: labelOf(name), type: "number", default: fallback };
}

function color(name: string, fallback: string | null): InputSpec {
  return { name, label: labelOf(name), type: "color", default: fallback };
}

function char(name: string, fallback: string): InputSpec {
  return { name, label: labelOf(name), type: "char", default: fallback };
}

function output(name: string, type: OutputSpec["type"]): OutputSpec {
  return { name, label: labelOf(name), type };
}

function spec(
  type: NodeType,
  category: NodeCategory,
  parts: {
    inputs?: readonly InputSpec[];
    values?: readonly ValueSpec[];
    outputs?: readonly OutputSpec[];
  },
): NodeSpec {
  return {
    type,
    label: labelOf(type),
    category,
    inputs: parts.inputs ?? [],
    values: parts.values ?? [],
    outputs: parts.outputs ?? [],
  };
}

function math(type: NodeType, ...inputs: InputSpec[]): NodeSpec {
  return spec(type, "math", { inputs, outputs: [output("value", "number")] });
}

function colorNode(type: NodeType, ...inputs: InputSpec[]): NodeSpec {
  return spec(type, "color", { inputs, outputs: [output("value", "color")] });
}

function switchNode(type: NodeType, port: InputSpec["type"], a: InputSpec, b: InputSpec): NodeSpec {
  return spec(type, "char", {
    inputs: [number("when", 0), a, b],
    outputs: [output("value", port)],
  });
}

const CELL_FIELDS = ["x", "y", "u", "v", "cols", "rows", "aspect"];

export const NODE_CATALOG: { readonly [T in NodeType]: NodeSpec } = {
  cell: spec("cell", "source", { outputs: CELL_FIELDS.map((name) => output(name, "number")) }),
  time: spec("time", "source", { outputs: [output("time", "number"), output("frame", "number")] }),
  param: spec("param", "source", {
    values: [{ kind: "param", name: "name", label: "Name" }],
    outputs: [output("value", "param")],
  }),
  number: spec("number", "source", {
    values: [{ kind: "number", name: "value", label: "Value", default: 0 }],
    outputs: [output("value", "number")],
  }),
  color: spec("color", "source", {
    values: [{ kind: "color", name: "value", label: "Value", default: "#ffffff" }],
    outputs: [output("value", "color")],
  }),
  char: spec("char", "source", {
    values: [{ kind: "char", name: "value", label: "Value", default: "#" }],
    outputs: [output("value", "char")],
  }),
  add: math("add", number("a", 0), number("b", 0)),
  subtract: math("subtract", number("a", 0), number("b", 0)),
  multiply: math("multiply", number("a", 1), number("b", 1)),
  divide: math("divide", number("a", 0), number("b", 1)),
  mod: math("mod", number("a", 0), number("b", 1)),
  power: math("power", number("a", 0), number("b", 1)),
  sqrt: math("sqrt", number("x", 0)),
  sin: math("sin", number("x", 0)),
  cos: math("cos", number("x", 0)),
  abs: math("abs", number("x", 0)),
  floor: math("floor", number("x", 0)),
  fract: math("fract", number("x", 0)),
  min: math("min", number("a", 0), number("b", 0)),
  max: math("max", number("a", 0), number("b", 0)),
  clamp: math("clamp", number("x", 0), number("min", 0), number("max", 1)),
  mix: math("mix", number("a", 0), number("b", 1), number("t", 0.5)),
  step: math("step", number("edge", 0.5), number("x", 0)),
  smoothstep: math("smoothstep", number("edge0", 0), number("edge1", 1), number("x", 0)),
  remap: math(
    "remap",
    number("x", 0),
    number("inMin", 0),
    number("inMax", 1),
    number("outMin", 0),
    number("outMax", 1),
  ),
  distance: math("distance", number("x1", 0), number("y1", 0), number("x2", 0), number("y2", 0)),
  noise: math("noise", number("x", 0), number("y", 0), number("z", 0)),
  hsl: colorNode("hsl", number("h", 0), number("s", 1), number("l", 0.5)),
  rgb: colorNode("rgb", number("r", 255), number("g", 255), number("b", 255)),
  mixColor: colorNode("mixColor", color("a", "#000000"), color("b", "#ffffff"), number("t", 0.5)),
  gradient: spec("gradient", "color", {
    inputs: [number("t", 0)],
    values: [
      {
        kind: "stops",
        name: "stops",
        label: "Stops",
        default: [
          { at: 0, color: "#000000" },
          { at: 1, color: "#ffffff" },
        ],
      },
    ],
    outputs: [output("value", "color")],
  }),
  ramp: spec("ramp", "char", {
    inputs: [number("t", 0)],
    values: [
      {
        kind: "text",
        name: "chars",
        label: "Chars",
        default: " .:-=+*#%@",
        minCodePoints: 1,
        maxCodePoints: 64,
        maxLines: 1,
      },
    ],
    outputs: [output("value", "char")],
  }),
  sprite: spec("sprite", "char", {
    inputs: [number("x", 0), number("y", 0), number("flip", 0)],
    values: [
      {
        kind: "text",
        name: "art",
        label: "Art",
        default: "",
        minCodePoints: 0,
        maxCodePoints: 160,
        maxLines: 64,
      },
    ],
    outputs: [output("char", "char"), output("mask", "number")],
  }),
  switchNumber: switchNode("switchNumber", "number", number("a", 0), number("b", 0)),
  switchColor: switchNode("switchColor", "color", color("a", "#ffffff"), color("b", "#000000")),
  switchChar: switchNode("switchChar", "char", char("a", "#"), char("b", " ")),
  output: spec("output", "char", {
    inputs: [char("char", " "), color("fg", null), color("bg", null)],
  }),
};

export function findInput(type: NodeType, port: string): InputSpec | undefined {
  return NODE_CATALOG[type].inputs.find((input) => input.name === port);
}

export function findOutput(type: NodeType, port: string): OutputSpec | undefined {
  return NODE_CATALOG[type].outputs.find((out) => out.name === port);
}

export function outputType(node: GraphNode, port: string, manifest: Manifest): PortType | null {
  const out = findOutput(node.type, port);
  if (!out) return null;
  if (out.type !== "param") return out.type;
  const name = node.values?.name;
  if (typeof name !== "string" || !Object.hasOwn(manifest.params, name)) return null;
  return manifest.params[name]?.type === "color" ? "color" : "number";
}
