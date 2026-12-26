import { z } from "../zod";
import type { PortType } from "./catalog";
import type { GroupId } from "./graph";
import {
  type BodyIssues,
  checkBody,
  checkPortValue,
  edgeSchema,
  MAX_EDGES,
  MAX_NODES,
  nodeSchema,
} from "./schema";

export const MAX_GROUPS = 32;
const MAX_GROUP_INPUTS = 16;
const MAX_GROUP_OUTPUTS = 8;
const MAX_GROUP_NAME = 40;

const PORT_TYPES = ["number", "color", "char", "layer"] as const satisfies readonly PortType[];
const portTypeSchema = z.enum(PORT_TYPES, "must be number, color, char or layer");
const RESERVED_INPUT_NAME = "group";

const portNameSchema = z
  .string()
  .regex(/^[a-zA-Z][a-zA-Z0-9]{0,31}$/, "must match ^[a-zA-Z][a-zA-Z0-9]{0,31}$");

const inputNameSchema = portNameSchema.refine((name) => name !== RESERVED_INPUT_NAME, {
  message: `"${RESERVED_INPUT_NAME}" is reserved for the id of the group in a group node`,
});

const defaultSchema = z.union([z.number(), z.string()], "must be a number or a string");

const inputPortSchema = z
  .object({ name: inputNameSchema, type: portTypeSchema, default: defaultSchema.exactOptional() })
  .superRefine((port, ctx) => {
    if (port.default === undefined) return;
    const message = checkPortValue(port.type, port.default);
    if (message) ctx.addIssue({ code: "custom", path: ["default"], message });
  });

const outputPortSchema = z.object({ name: portNameSchema, type: portTypeSchema });

function checkPortNames(
  field: "inputs" | "outputs",
  ports: readonly { name: string }[],
  ctx: BodyIssues,
) {
  const names = new Set<string>();
  ports.forEach((port, index) => {
    if (names.has(port.name)) {
      ctx.addIssue({
        code: "custom",
        path: [field, index, "name"],
        message: `"${port.name}" is used by more than one ${field === "inputs" ? "input" : "output"}`,
      });
    }
    names.add(port.name);
  });
}

export const groupSchema = z
  .object({
    id: z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,32}$/, "must match ^[A-Za-z0-9_-]{1,32}$")
      .transform((id) => id as GroupId),
    name: z.string().min(1).max(MAX_GROUP_NAME),
    inputs: z.array(inputPortSchema).max(MAX_GROUP_INPUTS),
    outputs: z.array(outputPortSchema).min(1).max(MAX_GROUP_OUTPUTS),
    nodes: z.array(nodeSchema).min(1).max(MAX_NODES),
    edges: z.array(edgeSchema).max(MAX_EDGES),
  })
  .superRefine(
    (group, ctx) => {
      checkPortNames("inputs", group.inputs, ctx);
      checkPortNames("outputs", group.outputs, ctx);
      checkBody(group, ctx);
    },
    { when: (payload) => payload.issues.length === 0 },
  );

export const groupsSchema = z
  .array(groupSchema)
  .max(MAX_GROUPS)
  .superRefine(
    (groups, ctx) => {
      const ids = new Set<string>();
      groups.forEach((group, index) => {
        if (ids.has(group.id)) {
          ctx.addIssue({
            code: "custom",
            path: [index, "id"],
            message: `"${group.id}" is used by more than one group`,
          });
        }
        ids.add(group.id);
      });
    },
    { when: (payload) => payload.issues.length === 0 },
  );
