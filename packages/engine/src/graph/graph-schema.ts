import { z } from "../zod";
import { groupsSchema } from "./group-schema";
import { checkBody, edgeSchema, MAX_EDGES, MAX_NODES, nodeSchema } from "./schema";

export const graphSchema = z
  .object({
    graphVersion: z.union([z.literal(1), z.literal(2)], "must be 1 or 2"),
    groups: groupsSchema.exactOptional(),
    nodes: z.array(nodeSchema).min(1).max(MAX_NODES),
    edges: z.array(edgeSchema).max(MAX_EDGES),
  })
  .superRefine((graph, ctx) => checkBody(graph, ctx), {
    when: (payload) => payload.issues.length === 0,
  });
