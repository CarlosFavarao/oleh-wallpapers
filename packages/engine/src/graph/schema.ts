import { isHexColor } from "../color";
import { renderableChar } from "../renderer/renderable-char";
import { z } from "../zod";
import {
  NODE_CATALOG,
  NODE_TYPES,
  type NodeType,
  type PortType,
  SPRITE_NAME_PATTERN,
  type ValueSpec,
} from "./catalog";
import type { GradientStop, NodeId } from "./graph";

export const MAX_NODES = 256;
export const MAX_EDGES = 1024;
const MAX_STOPS = 8;
const MIN_STOPS = 2;
const MAX_PORT_NAME = 64;
const MAX_PARAM_NAME = 32;

const finiteNumber = z.number("must be a finite number");

function counted(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

const NODE_ID_RULE = "must match ^[A-Za-z0-9_-]{1,32}$";

const numberShape = z.custom<number>((value) => typeof value === "number");

const STOP_SHAPE = "stop must be an object with at and color";

const stopSchema = z.object({ at: numberShape, color: z.string() }, STOP_SHAPE);

const valueSchema = z.union([numberShape, z.string(), z.array(stopSchema)], {
  error: (issue) =>
    Array.isArray(issue.input)
      ? STOP_SHAPE
      : "must be a number, a string or a list of gradient stops",
});

const valuesSchema = z
  .unknown()
  .refine(
    (values) =>
      typeof values !== "object" || values === null || !Object.hasOwn(values, "__proto__"),
    { path: ["__proto__"], message: "is not an input or value of the node" },
  )
  .pipe(z.record(z.string(), valueSchema));

function codePointsOf(text: string): string[] {
  return [...text];
}

function checkChar(value: string): string | null {
  const points = codePointsOf(value);
  const [first] = points;
  if (points.length !== 1 || first === undefined) return "must be exactly one character";
  const codePoint = first.codePointAt(0);
  if (codePoint === undefined || renderableChar(codePoint) !== codePoint) {
    return "must be a printable character of the Basic Multilingual Plane, not a wide one";
  }
  return null;
}

function checkColor(value: string): string | null {
  return isHexColor(value) ? null : "must be a #rgb or #rrggbb color";
}

function checkStops(stops: readonly GradientStop[]): string | null {
  if (stops.length < MIN_STOPS || stops.length > MAX_STOPS) {
    return `must have ${MIN_STOPS} to ${MAX_STOPS} stops`;
  }
  let previous = 0;
  for (const stop of stops) {
    if (!Number.isFinite(stop.at)) return "stop at must be a finite number";
    if (stop.at < 0 || stop.at > 1) return "stop at must be from 0 to 1";
    if (stop.at < previous) return "stops must not decrease in at";
    previous = stop.at;
    if (checkColor(stop.color)) return "stop color must be a #rgb or #rrggbb color";
  }
  return null;
}

function checkText(value: string, limits: Extract<ValueSpec, { kind: "text" }>): string | null {
  const lines = value.split("\n");
  if (lines.length > limits.maxLines)
    return `must have at most ${counted(limits.maxLines, "line")}`;
  if (codePointsOf(value).length < limits.minCodePoints) {
    return `must have at least ${counted(limits.minCodePoints, "character")}`;
  }
  for (const line of lines) {
    const points = codePointsOf(line);
    if (points.length > limits.maxCodePoints) {
      return `lines must have at most ${counted(limits.maxCodePoints, "character")}`;
    }
    for (const point of points) {
      const problem = checkChar(point);
      if (problem) return `has a character that ${problem}`;
    }
  }
  return null;
}

type Rule = ValueSpec | { readonly kind: PortType };

function ruleFor(type: NodeType, key: string): Rule | null {
  const spec = NODE_CATALOG[type];
  const input = spec.inputs.find((candidate) => candidate.name === key);
  if (input) return { kind: input.type };
  return spec.values.find((candidate) => candidate.name === key) ?? null;
}

function onString(
  value: unknown,
  wrongType: string,
  check: (text: string) => string | null,
): string | null {
  return typeof value === "string" ? check(value) : wrongType;
}

function integerMessage(rule: Extract<ValueSpec, { kind: "integer" }>): string {
  if (rule.min === undefined || rule.max === undefined) return "must be an integer";
  return `must be an integer from ${rule.min} to ${rule.max}`;
}

export function checkPortValue(type: PortType, value: unknown): string | null {
  return checkValue({ kind: type }, value);
}

function checkValue(rule: Rule, value: unknown): string | null {
  switch (rule.kind) {
    case "number":
      return typeof value === "number" && Number.isFinite(value) ? null : "must be a finite number";
    case "color":
      return onString(value, "must be a color like #rrggbb", checkColor);
    case "char":
      return onString(value, "must be a single character", checkChar);
    case "layer":
      return "cannot be set; a layer input takes only a connection";
    case "integer":
      return typeof value === "number" &&
        Number.isInteger(value) &&
        value >= (rule.min ?? Number.NEGATIVE_INFINITY) &&
        value <= (rule.max ?? Number.POSITIVE_INFINITY)
        ? null
        : integerMessage(rule);
    case "choice":
      return typeof value === "string" && rule.options.includes(value)
        ? null
        : `must be one of ${rule.options.map((option) => `"${option}"`).join(", ")}`;
    case "sprite":
      return onString(value, "must be the name of a sprite", (name) =>
        SPRITE_NAME_PATTERN.test(name) ? null : "must match ^[a-z0-9][a-z0-9-]{0,31}$",
      );
    case "param":
      return onString(value, "must be the name of a parameter", (name) =>
        name.length >= 1 && name.length <= MAX_PARAM_NAME
          ? null
          : `must have 1 to ${MAX_PARAM_NAME} characters`,
      );
    case "text":
      return onString(value, "must be text", (text) => checkText(text, rule));
    case "stops":
      return Array.isArray(value) ? checkStops(value) : "must be a list of gradient stops";
  }
}

export const nodeSchema = z
  .object({
    id: z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,32}$/, NODE_ID_RULE)
      .transform((id) => id as NodeId),
    type: z.enum(NODE_TYPES),
    position: z.object({ x: finiteNumber, y: finiteNumber }),
    values: valuesSchema.exactOptional(),
  })
  .superRefine(
    (node, ctx) => {
      for (const [key, value] of Object.entries(node.values ?? {})) {
        const rule = ruleFor(node.type, key);
        if (!rule && node.type === "group") continue;
        const message = rule ? checkValue(rule, value) : `is not an input or value of ${node.type}`;
        if (message) ctx.addIssue({ code: "custom", path: ["values", key], message });
      }
    },
    {
      when: (payload) =>
        !payload.issues.some(
          (issue) => !issue.path?.length || ["type", "values"].includes(String(issue.path[0])),
        ),
    },
  );

type GraphEdgeShape = {
  readonly from: { readonly node: string };
  readonly to: { readonly node: string };
};

const portSchema = z.object({
  node: z
    .string()
    .max(MAX_PORT_NAME)
    .transform((id) => id as NodeId),
  port: z.string().max(MAX_PORT_NAME),
});

export const edgeSchema = z.object({ from: portSchema, to: portSchema });

export type BodyIssues = {
  addIssue(issue: { code: "custom"; path: (string | number)[]; message: string }): void;
};

export function checkBody(
  body: {
    readonly nodes: readonly { readonly id: string }[];
    readonly edges: readonly GraphEdgeShape[];
  },
  ctx: BodyIssues,
): void {
  const ids = new Set<string>();
  body.nodes.forEach((node, index) => {
    if (ids.has(node.id)) {
      ctx.addIssue({
        code: "custom",
        path: ["nodes", index, "id"],
        message: `"${node.id}" is used by more than one node`,
      });
    }
    ids.add(node.id);
  });
  body.edges.forEach((edge, index) => {
    for (const end of ["from", "to"] as const) {
      if (!ids.has(edge[end].node)) {
        ctx.addIssue({
          code: "custom",
          path: ["edges", index, end, "node"],
          message: `refers to the node "${edge[end].node}", which does not exist`,
        });
      }
    }
  });
}
