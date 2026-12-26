import { hexColorToNumber, isHexColor } from "../color";
import { z } from "../zod";

const hexColor = z.string().refine(isHexColor, "must be a #rgb or #rrggbb color");

type ParamRule =
  | { type: "number"; min: number; max: number }
  | { type: "boolean" }
  | { type: "color" }
  | { type: "select"; options: string[] };

export function paramValueSchema(rule: ParamRule): z.ZodType<number | boolean | string> {
  switch (rule.type) {
    case "number":
      return z.number().min(rule.min).max(rule.max);
    case "boolean":
      return z.boolean();
    case "color":
      return hexColor.transform(hexColorToNumber);
    case "select":
      return z.string().refine((text) => rule.options.includes(text), "must be one of options");
  }
}

function noIssuesAt(...keys: string[]) {
  return (payload: z.core.ParsePayload) =>
    !payload.issues.some((issue) => keys.includes(String(issue.path?.[0])));
}

function checkDefault(spec: ParamRule & { default: unknown }, ctx: z.RefinementCtx) {
  const result = paramValueSchema(spec).safeParse(spec.default);
  for (const { message } of result.error?.issues ?? []) {
    ctx.addIssue({ code: "custom", path: ["default"], message });
  }
}

const label = z.string().min(1).max(40);
const description = z.string().max(140).optional();
const restart = z.boolean().default(false);

const numberParam = z
  .object({
    type: z.literal("number"),
    label,
    description,
    restart,
    min: z.number(),
    max: z.number(),
    step: z.number().positive().optional(),
    default: z.number(),
  })
  .refine((spec) => spec.min <= spec.max, {
    path: ["max"],
    error: "must be >= min",
    when: noIssuesAt("min", "max"),
  })
  .superRefine(checkDefault, { when: noIssuesAt("min", "max", "default") });

const booleanParam = z.object({
  type: z.literal("boolean"),
  label,
  description,
  restart,
  default: z.boolean(),
});

const colorParam = z.object({
  type: z.literal("color"),
  label,
  description,
  restart,
  default: hexColor,
});

const optionList = z.custom<unknown[]>(
  (value) => Array.isArray(value) && value.length >= 2 && value.length <= 16,
  "must be a list of 2 to 16 options",
);

const selectParam = z
  .object({
    type: z.literal("select"),
    label,
    description,
    restart,
    options: optionList.pipe(z.array(z.string())),
    default: z.string(),
  })
  .superRefine(checkDefault, { when: noIssuesAt("options", "default") });

const paramSchema = z.discriminatedUnion("type", [
  numberParam,
  booleanParam,
  colorParam,
  selectParam,
]);

export const PARAM_KEY_RULE = "must match ^[a-zA-Z][a-zA-Z0-9]{0,31}$";

const paramKeySchema = z.string().regex(/^[a-zA-Z][a-zA-Z0-9]{0,31}$/, PARAM_KEY_RULE);

const render = z.object({
  fps: z.int().min(1).max(60).default(30),
  fontSize: z.number().min(8).max(48).default(16),
  cols: z.int().min(20).max(400).optional(),
  background: hexColor.default("#000000"),
  foreground: hexColor.default("#ffffff"),
  glow: z.number().min(0).max(1).optional(),
});

export const manifestSchema = z.object({
  apiVersion: z.literal(1, "must be 1"),
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{1,47}$/, "must match ^[a-z0-9][a-z0-9-]{1,47}$"),
  name: z.string().min(1).max(60),
  version: z
    .string()
    .regex(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/, "must be MAJOR.MINOR.PATCH"),
  author: z.string().min(1).max(60),
  description: z.string().max(280).optional(),
  license: z.string().min(1).optional(),
  render: render.prefault({}),
  params: z.record(paramKeySchema, paramSchema).default({}),
});
