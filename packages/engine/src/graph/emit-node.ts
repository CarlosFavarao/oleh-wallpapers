import { hexColorToNumber } from "../color";
import type { Manifest } from "../manifest/manifest";
import { type GroupNodeType, NODE_CATALOG, type NodeType } from "./catalog";
import { CompileFailure } from "./compile-shared";
import type { HelperName } from "./generated-helpers";
import type { GradientStop, GraphNode } from "./graph";
import { arrayLiteral, colorLiteral, numberLiteral, stringLiteral } from "./literals";
import { spriteTables } from "./sprite-art";

export type Declaration = { readonly name: string; readonly expression: string };

export function renderDeclaration({ name, expression }: Declaration): string {
  return `const ${name} = ${expression};`;
}

export type StatementPart = {
  readonly rateOf: string;
  readonly uses: readonly string[];
  readonly statements: readonly Declaration[];
};

export type NodeCode = {
  readonly statements: readonly Declaration[];
  readonly outputs: Readonly<Record<string, string>>;
  readonly parts?: readonly StatementPart[];
};

export function statementParts(code: NodeCode): readonly StatementPart[] {
  if (code.parts) return code.parts;
  const names = Object.keys(code.outputs);
  return [{ rateOf: names[0] ?? "", uses: names, statements: code.statements }];
}

export type EmitScope = {
  readonly tables: string[];
  readonly helpers: Set<HelperName>;
};

type Input = (name: string) => string;
type MathRule = { readonly helper?: HelperName; readonly expression: (input: Input) => string };

const SOURCE_AND_SPECIAL_TYPES = [
  "cell",
  "time",
  "param",
  "number",
  "color",
  "char",
  "gradient",
  "ramp",
  "sprite",
  "output",
  "wave",
  "travel",
  "pingpong",
  "wander",
] as const;

export const LAYER_NODE_TYPES = [
  "fill",
  "spriteLayer",
  "particles",
  "text",
  "stack",
  "scene",
] as const;

export type LayerNodeType = (typeof LAYER_NODE_TYPES)[number];

export function isLayerNodeType(type: NodeType): type is LayerNodeType {
  return (LAYER_NODE_TYPES as readonly NodeType[]).includes(type);
}

type MathType = Exclude<
  NodeType,
  (typeof SOURCE_AND_SPECIAL_TYPES)[number] | LayerNodeType | GroupNodeType
>;

const FINITE_GUARDED: ReadonlySet<NodeType> = new Set([
  "ramp",
  "sprite",
  "hsl",
  "rgb",
  "mixColor",
  "gradient",
]);

const MATH: Record<MathType, MathRule> = {
  add: { expression: (i) => `${i("a")} + ${i("b")}` },
  subtract: { expression: (i) => `${i("a")} - ${i("b")}` },
  multiply: { expression: (i) => `${i("a")} * ${i("b")}` },
  divide: { expression: (i) => `${i("b")} === 0 ? 0 : ${i("a")} / ${i("b")}` },
  mod: {
    expression: (i) =>
      `${i("b")} === 0 ? 0 : ${i("a")} - ${i("b")} * Math.floor(${i("a")} / ${i("b")})`,
  },
  power: { helper: "power", expression: (i) => `power(${i("a")}, ${i("b")})` },
  sqrt: { expression: (i) => `${i("x")} < 0 ? 0 : Math.sqrt(${i("x")})` },
  sin: { expression: (i) => `Math.sin(${i("x")})` },
  cos: { expression: (i) => `Math.cos(${i("x")})` },
  abs: { expression: (i) => `Math.abs(${i("x")})` },
  floor: { expression: (i) => `Math.floor(${i("x")})` },
  fract: { expression: (i) => `${i("x")} - Math.floor(${i("x")})` },
  min: { expression: (i) => `Math.min(${i("a")}, ${i("b")})` },
  max: { expression: (i) => `Math.max(${i("a")}, ${i("b")})` },
  clamp: { expression: (i) => `Math.min(Math.max(${i("x")}, ${i("min")}), ${i("max")})` },
  mix: { expression: (i) => `${i("a")} + (${i("b")} - ${i("a")}) * ${i("t")}` },
  step: { expression: (i) => `${i("x")} < ${i("edge")} ? 0 : 1` },
  smoothstep: {
    helper: "smoothstep",
    expression: (i) => `smoothstep(${i("edge0")}, ${i("edge1")}, ${i("x")})`,
  },
  remap: {
    helper: "remap",
    expression: (i) =>
      `remap(${i("x")}, ${i("inMin")}, ${i("inMax")}, ${i("outMin")}, ${i("outMax")})`,
  },
  distance: {
    helper: "distance",
    expression: (i) => `distance(${i("x1")}, ${i("y1")}, ${i("x2")}, ${i("y2")})`,
  },
  noise: { helper: "noise", expression: (i) => `noise(${i("x")}, ${i("y")}, ${i("z")})` },
  hsl: { expression: (i) => `ctx.hsl(${i("h")}, ${i("s")}, ${i("l")})` },
  rgb: { expression: (i) => `ctx.rgb(${i("r")}, ${i("g")}, ${i("b")})` },
  mixColor: {
    helper: "mixColor",
    expression: (i) => `mixColor(${i("a")}, ${i("b")}, ${i("t")})`,
  },
  switchNumber: { expression: switchExpression },
  switchColor: { expression: switchExpression },
  switchChar: { expression: switchExpression },
};

const CELL_ACCESSORS: Readonly<Record<string, string>> = {
  x: "cell.x",
  y: "cell.y",
  u: "cell.u",
  v: "cell.v",
  cols: "ctx.cols",
  rows: "ctx.rows",
  aspect: "ctx.aspect",
};

const TIME_ACCESSORS: Readonly<Record<string, string>> = {
  time: "ctx.time",
  frame: "ctx.frame",
};

function switchExpression(i: Input): string {
  return `${i("when")} >= 0.5 ? ${i("a")} : ${i("b")}`;
}

export function textValue(node: GraphNode, name: string): string {
  const value = node.values?.[name];
  if (typeof value === "string") return value;
  const spec = NODE_CATALOG[node.type].values.find((entry) => entry.name === name);
  return spec && "default" in spec && typeof spec.default === "string" ? spec.default : "";
}

function stopsValue(node: GraphNode): readonly GradientStop[] {
  const value = node.values?.stops;
  if (Array.isArray(value)) return value;
  const spec = NODE_CATALOG[node.type].values.find((entry) => entry.kind === "stops");
  return spec?.kind === "stops" ? spec.default : [];
}

export function numberValue(node: GraphNode, name: string): number {
  const value = node.values?.[name];
  if (typeof value === "number") return value;
  const catalog = NODE_CATALOG[node.type];
  const input = catalog.inputs.find((entry) => entry.name === name);
  if (typeof input?.default === "number") return input.default;
  const spec = catalog.values.find((entry) => entry.name === name);
  return spec?.kind === "number" || spec?.kind === "integer" ? spec.default : 0;
}

function declare(name: string, expression: string): NodeCode {
  return { statements: [{ name, expression }], outputs: { value: name } };
}

function paramCode(
  node: GraphNode,
  prefix: string,
  manifest: Manifest,
  scope: EmitScope,
): NodeCode {
  const name = textValue(node, "name");
  const access = `ctx.params[${stringLiteral(name)}]`;
  const spec = manifest.params[name];
  if (spec?.type === "boolean") return declare(`${prefix}_value`, `${access} ? 1 : 0`);
  if (spec?.type === "select") {
    const options = `${prefix}_options`;
    scope.tables.push(`const ${options} = ${arrayLiteral(spec.options.map(stringLiteral))};`);
    return declare(`${prefix}_value`, `${options}.indexOf(${access})`);
  }
  return { statements: [], outputs: { value: access } };
}

function glyphTable(rows: readonly (readonly string[])[]): string {
  return arrayLiteral(rows.map((row) => arrayLiteral(row.map(stringLiteral))));
}

function spriteCode(
  node: GraphNode,
  prefix: string,
  input: Input,
  flipWired: boolean,
  scope: EmitScope,
): NodeCode {
  const { rows, mirrored } = spriteTables(textValue(node, "art"));
  const mirroredNow = numberValue(node, "flip") >= 0.5;
  const normalName = `${prefix}_rows`;
  const mirroredName = `${prefix}_mirrored`;
  if (flipWired || !mirroredNow) scope.tables.push(`const ${normalName} = ${glyphTable(rows)};`);
  if (flipWired || mirroredNow)
    scope.tables.push(`const ${mirroredName} = ${glyphTable(mirrored)};`);
  scope.helpers.add("glyphAt");
  let source = mirroredNow ? mirroredName : normalName;
  if (flipWired) source = `${input("flip")} >= 0.5 ? ${mirroredName} : ${normalName}`;
  const char = `${prefix}_char`;
  return {
    statements: [
      {
        name: char,
        expression: `glyphAt(${source}, cell.x - Math.floor(${input("x")}), cell.y - Math.floor(${input("y")}))`,
      },
      { name: `${prefix}_mask`, expression: `${char} === " " ? 0 : 1` },
    ],
    outputs: { char, mask: `${prefix}_mask` },
  };
}

function gradientCode(node: GraphNode, prefix: string, input: Input, scope: EmitScope): NodeCode {
  const stops = stopsValue(node);
  scope.tables.push(
    `const ${prefix}_positions = ${arrayLiteral(stops.map((stop) => numberLiteral(stop.at)))};`,
    `const ${prefix}_colors = ${arrayLiteral(stops.map((stop) => colorLiteral(hexColorToNumber(stop.color))))};`,
  );
  scope.helpers.add("gradient");
  return declare(
    `${prefix}_value`,
    `gradient(${input("t")}, ${prefix}_positions, ${prefix}_colors)`,
  );
}

function rampCode(node: GraphNode, prefix: string, input: Input, scope: EmitScope): NodeCode {
  const glyphs = [...textValue(node, "chars")];
  scope.tables.push(`const ${prefix}_chars = ${arrayLiteral(glyphs.map(stringLiteral))};`);
  const index = `Math.round(Math.min(Math.max(${input("t")}, 0), 1) * ${glyphs.length - 1})`;
  return declare(`${prefix}_value`, `${prefix}_chars[${index}]`);
}

const TAU = "2 * Math.PI";

function waveCode(prefix: string, input: Input): NodeCode {
  const [center, amplitude, period, phase] = ["center", "amplitude", "period", "phase"].map(input);
  return declare(
    `${prefix}_value`,
    `${period} === 0 ? ${center} : ${center} + ${amplitude} * Math.sin(${TAU} * (ctx.time / ${period} + ${phase}))`,
  );
}

function travelCode(prefix: string, input: Input, bounce: boolean): NodeCode {
  const [from, to, period, phase] = ["from", "to", "period", "phase"].map(input);
  const progress = `${prefix}_progress`;
  const shape = bounce ? `1 - Math.abs(2 * ${progress} - 1)` : progress;
  const cycle = [
    { name: `${prefix}_cycle`, expression: `ctx.time / ${period} + ${phase}` },
    { name: progress, expression: `${prefix}_cycle - Math.floor(${prefix}_cycle)` },
  ];
  const value = [
    {
      name: `${prefix}_value`,
      expression: `${period} === 0 ? ${from} : ${from} + (${to} - ${from}) * (${shape})`,
    },
  ];
  if (!bounce) return { statements: [...cycle, ...value], outputs: { value: `${prefix}_value` } };
  const back = [
    { name: `${prefix}_back`, expression: `${period} !== 0 && ${progress} >= 0.5 ? 1 : 0` },
  ];
  const parts: StatementPart[] = [
    { rateOf: "back", uses: ["back", "value"], statements: cycle },
    { rateOf: "value", uses: ["value"], statements: value },
    { rateOf: "back", uses: ["back"], statements: back },
  ];
  return {
    statements: parts.flatMap((part) => part.statements),
    outputs: { value: `${prefix}_value`, back: `${prefix}_back` },
    parts,
  };
}

function wanderCode(node: GraphNode, prefix: string, input: Input, scope: EmitScope): NodeCode {
  const seed = numberLiteral(Math.trunc(numberValue(node, "seed")));
  const offset = (z: number) => `(noise(ctx.time * ${input("speed")}, ${seed}, ${z}) * 2 - 1)`;
  scope.helpers.add("noise");
  const parts: StatementPart[] = [
    {
      rateOf: "x",
      uses: ["x"],
      statements: [
        { name: `${prefix}_x`, expression: `${input("x")} + ${offset(0)} * ${input("radius")}` },
      ],
    },
    {
      rateOf: "y",
      uses: ["y"],
      statements: [
        { name: `${prefix}_y`, expression: `${input("y")} + ${offset(7)} * ${input("radius")}` },
      ],
    },
  ];
  return {
    statements: parts.flatMap((part) => part.statements),
    outputs: { x: `${prefix}_x`, y: `${prefix}_y` },
    parts,
  };
}

export type NodeEmitInput = {
  readonly node: GraphNode;
  readonly index: number;
  readonly manifest: Manifest;
  readonly scope: EmitScope;
  readonly input: Input;
  readonly isWired: (name: string) => boolean;
};

function guardNumbers(
  node: GraphNode,
  input: Input,
  isWired: (name: string) => boolean,
  scope: EmitScope,
): Input {
  if (!FINITE_GUARDED.has(node.type)) return input;
  const numbers = new Set(
    NODE_CATALOG[node.type].inputs
      .filter((spec) => spec.type === "number")
      .map((spec) => spec.name),
  );
  return (name) => {
    if (!numbers.has(name) || !isWired(name)) return input(name);
    scope.helpers.add("finite");
    return `finite(${input(name)})`;
  };
}

export function emitNode({
  node,
  index,
  manifest,
  scope,
  input: rawInput,
  isWired,
}: NodeEmitInput): NodeCode {
  const prefix = `n${index}`;
  const input = guardNumbers(node, rawInput, isWired, scope);
  switch (node.type) {
    case "cell":
      return { statements: [], outputs: CELL_ACCESSORS };
    case "time":
      return { statements: [], outputs: TIME_ACCESSORS };
    case "param":
      return paramCode(node, prefix, manifest, scope);
    case "number":
      return { statements: [], outputs: { value: numberLiteral(numberValue(node, "value")) } };
    case "color":
      return {
        statements: [],
        outputs: { value: colorLiteral(hexColorToNumber(textValue(node, "value"))) },
      };
    case "char":
      return { statements: [], outputs: { value: stringLiteral(textValue(node, "value")) } };
    case "gradient":
      return gradientCode(node, prefix, input, scope);
    case "ramp":
      return rampCode(node, prefix, input, scope);
    case "sprite":
      return spriteCode(node, prefix, input, isWired("flip"), scope);
    case "wave":
      return waveCode(prefix, input);
    case "travel":
      return travelCode(prefix, input, false);
    case "pingpong":
      return travelCode(prefix, input, true);
    case "wander":
      return wanderCode(node, prefix, input, scope);
    case "output":
    case "fill":
    case "spriteLayer":
    case "particles":
    case "text":
    case "stack":
    case "scene":
      throw new CompileFailure(node.id, `${node.type} has no value code; it is drawn as a layer`);
    case "groupInput":
    case "groupOutput":
    case "group":
      throw new CompileFailure(node.id, `${node.type} must be expanded before compiling`);
    default: {
      const rule = MATH[node.type];
      if (rule.helper) scope.helpers.add(rule.helper);
      return declare(`${prefix}_value`, rule.expression(input));
    }
  }
}
