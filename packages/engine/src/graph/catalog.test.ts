import { assert, describe, expect, it } from "vitest";
import { type Manifest, parseManifest } from "../manifest/manifest";
import { findInput, NODE_CATALOG, NODE_TYPES, type NodeType, outputType } from "./catalog";
import type { GraphNode, NodeId } from "./graph";

const SPEC_INPUTS: Record<NodeType, string> = {
  cell: "",
  time: "",
  param: "",
  number: "",
  color: "",
  char: "",
  add: "a=0 b=0",
  subtract: "a=0 b=0",
  multiply: "a=1 b=1",
  divide: "a=0 b=1",
  mod: "a=0 b=1",
  power: "a=0 b=1",
  sqrt: "x=0",
  sin: "x=0",
  cos: "x=0",
  abs: "x=0",
  floor: "x=0",
  fract: "x=0",
  min: "a=0 b=0",
  max: "a=0 b=0",
  clamp: "x=0 min=0 max=1",
  mix: "a=0 b=1 t=0.5",
  step: "edge=0.5 x=0",
  smoothstep: "edge0=0 edge1=1 x=0",
  remap: "x=0 inMin=0 inMax=1 outMin=0 outMax=1",
  distance: "x1=0 y1=0 x2=0 y2=0",
  noise: "x=0 y=0 z=0",
  hsl: "h=0 s=1 l=0.5",
  rgb: "r=255 g=255 b=255",
  mixColor: "a=#000000 b=#ffffff t=0.5",
  gradient: "t=0",
  ramp: "t=0",
  sprite: "x=0 y=0 flip=0",
  switchNumber: "when=0 a=0 b=0",
  switchColor: "when=0 a=#ffffff b=#000000",
  switchChar: "when=0 a=# b=' '",
  output: "char=' ' fg=- bg=-",
  fill: "char=' ' fg=- bg=- mask=1",
  spriteLayer: "x=0 y=0 flip=0 tint=-",
  particles: "speed=1 left=0 right=1 top=0 bottom=1 char=* color=-",
  text: "x=0 y=0 color=-",
  stack: "a=- b=- c=- d=-",
  scene: "layer1=- layer2=- layer3=- layer4=- layer5=- layer6=- layer7=- layer8=-",
  wave: "center=0 amplitude=1 period=4 phase=0",
  travel: "from=0 to=1 period=10 phase=0",
  pingpong: "from=0 to=1 period=10 phase=0",
  wander: "x=0 y=0 radius=4 speed=0.2",
  groupInput: "",
  groupOutput: "",
  group: "",
};

const SPEC_VALUES: Record<NodeType, string> = {
  cell: "",
  time: "",
  param: "name",
  number: "value=0",
  color: "value=#ffffff",
  char: "value=#",
  add: "",
  subtract: "",
  multiply: "",
  divide: "",
  mod: "",
  power: "",
  sqrt: "",
  sin: "",
  cos: "",
  abs: "",
  floor: "",
  fract: "",
  min: "",
  max: "",
  clamp: "",
  mix: "",
  step: "",
  smoothstep: "",
  remap: "",
  distance: "",
  noise: "",
  hsl: "",
  rgb: "",
  mixColor: "",
  gradient: "stops=0:#000000,1:#ffffff",
  ramp: "chars= .:-=+*#%@",
  sprite: "art",
  switchNumber: "",
  switchColor: "",
  switchChar: "",
  output: "",
  fill: "",
  spriteLayer: "sprite art",
  particles: "kind=fall count=40 seed=1 chars",
  text: "text",
  stack: "",
  scene: "",
  wave: "",
  travel: "",
  pingpong: "",
  wander: "seed=1",
  groupInput: "",
  groupOutput: "",
  group: "group",
};

const SPEC_OUTPUTS: Record<NodeType, string> = {
  cell: "x:number y:number u:number v:number cols:number rows:number aspect:number",
  time: "time:number frame:number",
  param: "value:param",
  number: "value:number",
  color: "value:color",
  char: "value:char",
  add: "value:number",
  subtract: "value:number",
  multiply: "value:number",
  divide: "value:number",
  mod: "value:number",
  power: "value:number",
  sqrt: "value:number",
  sin: "value:number",
  cos: "value:number",
  abs: "value:number",
  floor: "value:number",
  fract: "value:number",
  min: "value:number",
  max: "value:number",
  clamp: "value:number",
  mix: "value:number",
  step: "value:number",
  smoothstep: "value:number",
  remap: "value:number",
  distance: "value:number",
  noise: "value:number",
  hsl: "value:color",
  rgb: "value:color",
  mixColor: "value:color",
  gradient: "value:color",
  ramp: "value:char",
  sprite: "char:char mask:number",
  switchNumber: "value:number",
  switchColor: "value:color",
  switchChar: "value:char",
  output: "",
  fill: "layer:layer",
  spriteLayer: "layer:layer",
  particles: "layer:layer",
  text: "layer:layer",
  stack: "layer:layer",
  scene: "",
  wave: "value:number",
  travel: "value:number",
  pingpong: "value:number back:number",
  wander: "x:number y:number",
  groupInput: "",
  groupOutput: "",
  group: "",
};

function quote(value: number | string | null): string {
  if (value === null) return "-";
  return value === " " ? "' '" : String(value);
}

function describeValue(value: (typeof NODE_CATALOG)[NodeType]["values"][number]): string {
  if (value.kind === "param" || value.kind === "sprite") return value.name;
  if (value.kind === "stops") {
    return `stops=${value.default.map((stop) => `${stop.at}:${stop.color}`).join(",")}`;
  }
  if (value.kind === "text" && (value.name === "art" || value.default === "")) return value.name;
  return `${value.name}=${quote(value.default)}`;
}

describe("NODE_CATALOG", () => {
  it("has one entry per node type of the spec", () => {
    expect(Object.keys(NODE_CATALOG).sort()).toEqual([...NODE_TYPES].sort());
    expect(NODE_TYPES).toHaveLength(50);
    for (const type of NODE_TYPES) expect(NODE_CATALOG[type].type).toBe(type);
  });

  it.each(NODE_TYPES)("%s matches the spec table", (type) => {
    const node = NODE_CATALOG[type];
    expect(node.inputs.map((i) => `${i.name}=${quote(i.default)}`).join(" ")).toBe(
      SPEC_INPUTS[type],
    );
    expect(node.values.map(describeValue).join(" ")).toBe(SPEC_VALUES[type]);
    expect(node.outputs.map((o) => `${o.name}:${o.type}`).join(" ")).toBe(SPEC_OUTPUTS[type]);
  });

  it("types every input as the spec does", () => {
    const nonNumber: Partial<Record<NodeType, Record<string, string>>> = {
      mixColor: { a: "color", b: "color" },
      switchColor: { a: "color", b: "color" },
      switchChar: { a: "char", b: "char" },
      output: { char: "char", fg: "color", bg: "color" },
      fill: { char: "char", fg: "color", bg: "color" },
      spriteLayer: { tint: "color" },
      particles: { char: "char", color: "color" },
      text: { color: "color" },
      stack: { a: "layer", b: "layer", c: "layer", d: "layer" },
      scene: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((slot) => [`layer${slot}`, "layer"])),
    };
    for (const type of NODE_TYPES) {
      for (const input of NODE_CATALOG[type].inputs) {
        expect(`${type}.${input.name}:${input.type}`).toBe(
          `${type}.${input.name}:${nonNumber[type]?.[input.name] ?? "number"}`,
        );
      }
    }
  });

  it("types the colored and character inputs as the spec does", () => {
    expect(findInput("mixColor", "a")?.type).toBe("color");
    expect(findInput("switchChar", "b")?.type).toBe("char");
    expect(findInput("output", "fg")?.type).toBe("color");
    expect(findInput("output", "char")?.type).toBe("char");
    expect(findInput("add", "nope")).toBeUndefined();
  });

  it("limits ramp and sprite text as the spec does", () => {
    const [ramp] = NODE_CATALOG.ramp.values;
    const [sprite] = NODE_CATALOG.sprite.values;
    expect(ramp).toMatchObject({ minCodePoints: 1, maxCodePoints: 64, maxLines: 1 });
    expect(sprite).toMatchObject({ minCodePoints: 0, maxCodePoints: 160, maxLines: 64 });
  });

  it("limits the scene values as the spec does", () => {
    const values = (type: NodeType) => NODE_CATALOG[type].values;
    expect(values("particles")).toMatchObject([
      { name: "kind", options: ["fall", "rise", "drift", "twinkle"] },
      { name: "count", min: 1, max: 2000 },
      { name: "seed" },
      { name: "chars", minCodePoints: 1, maxCodePoints: 16, maxLines: 1 },
    ]);
    expect(values("text")).toMatchObject([
      { name: "text", minCodePoints: 1, maxCodePoints: 200, required: true },
    ]);
    expect(values("spriteLayer")).toMatchObject([
      { name: "sprite" },
      { name: "art", minCodePoints: 0, maxCodePoints: 160, maxLines: 64 },
    ]);
  });

  it("marks the scene nodes as graph version 2 and the rest as version 1", () => {
    const scene = ["fill", "spriteLayer", "particles", "text", "stack", "scene"];
    const motion = ["wave", "travel", "pingpong", "wander"];
    const groups = ["groupInput", "groupOutput", "group"];
    for (const type of NODE_TYPES) {
      const expected = [...scene, ...motion, ...groups].includes(type) ? 2 : 1;
      expect(NODE_CATALOG[type].graphVersion).toBe(expected);
    }
  });

  it("limits the group id of a group node as the spec does", () => {
    expect(NODE_CATALOG.group.values).toMatchObject([
      { name: "group", minCodePoints: 1, maxCodePoints: 32, maxLines: 1, required: true },
    ]);
  });

  it("names only inputs of the node itself in dependsOn", () => {
    for (const type of NODE_TYPES) {
      const inputs = NODE_CATALOG[type].inputs.map((input) => input.name);
      for (const output of NODE_CATALOG[type].outputs) {
        for (const name of output.dependsOn ?? []) {
          expect(inputs, `${type}.${output.name} depends on ${name}`).toContain(name);
        }
      }
    }
  });

  it("labels nodes and ports in English with a capital first letter", () => {
    expect(NODE_CATALOG.add.label).toBe("Add");
    expect(NODE_CATALOG.remap.label).toBe("Remap");
    expect(NODE_CATALOG.mixColor.label).toBe("Mix color");
    expect(findInput("remap", "inMin")?.label).toBe("In min");
    expect(NODE_CATALOG.hsl.label).toBe("HSL");
    expect(NODE_CATALOG.rgb.label).toBe("RGB");
    expect(findInput("smoothstep", "edge0")?.label).toBe("Edge 0");
    expect(findInput("smoothstep", "edge1")?.label).toBe("Edge 1");
    expect(findInput("distance", "x1")?.label).toBe("X 1");
    expect(findInput("distance", "y2")?.label).toBe("Y 2");
    expect(NODE_CATALOG.switchNumber.label).toBe("Switch number");
  });
});

function manifestWith(params: Record<string, unknown>): Manifest {
  const result = parseManifest({
    apiVersion: 1,
    id: "demo",
    name: "Demo",
    version: "1.0.0",
    author: "Me",
    params,
  });
  assert(result.ok, "manifest must parse");
  return result.value;
}

function node(type: NodeType, values?: GraphNode["values"]): GraphNode {
  const base = { id: "n" as NodeId, type, position: { x: 0, y: 0 } };
  return values ? { ...base, values } : base;
}

describe("outputType", () => {
  const manifest = manifestWith({
    speed: { type: "number", label: "Speed", min: 0, max: 1, default: 0 },
    on: { type: "boolean", label: "On", default: true },
    mode: { type: "select", label: "Mode", options: ["a", "b"], default: "a" },
    tint: { type: "color", label: "Tint", default: "#ff0000" },
  });

  it("reads fixed types from the catalog", () => {
    expect(outputType(node("add"), "value", manifest)).toBe("number");
    expect(outputType(node("hsl"), "value", manifest)).toBe("color");
    expect(outputType(node("sprite"), "char", manifest)).toBe("char");
    expect(outputType(node("sprite"), "mask", manifest)).toBe("number");
  });

  it("returns null for a port that is not an output", () => {
    expect(outputType(node("add"), "a", manifest)).toBeNull();
    expect(outputType(node("output"), "value", manifest)).toBeNull();
  });

  it("resolves param through the manifest", () => {
    expect(outputType(node("param", { name: "speed" }), "value", manifest)).toBe("number");
    expect(outputType(node("param", { name: "on" }), "value", manifest)).toBe("number");
    expect(outputType(node("param", { name: "mode" }), "value", manifest)).toBe("number");
    expect(outputType(node("param", { name: "tint" }), "value", manifest)).toBe("color");
  });

  it("returns null for a param without a valid parameter", () => {
    expect(outputType(node("param"), "value", manifest)).toBeNull();
    expect(outputType(node("param", { name: "ghost" }), "value", manifest)).toBeNull();
    expect(outputType(node("param", { name: 3 }), "value", manifest)).toBeNull();
    expect(outputType(node("param", { name: "toString" }), "value", manifest)).toBeNull();
  });
});
