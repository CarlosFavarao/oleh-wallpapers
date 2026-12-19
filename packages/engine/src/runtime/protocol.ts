import { z } from "../zod";

const colorValue = z.number().int().min(0).max(0xffffff);
const positiveInt = z.number().int().positive();

const uint32Buffer = z.custom<Uint32Array<ArrayBuffer>>(
  (value) => value instanceof Uint32Array && value.buffer instanceof ArrayBuffer,
  "must be a Uint32Array",
);

const gridBuffersSchema = z
  .object({
    cols: positiveInt,
    rows: positiveInt,
    chars: uint32Buffer,
    fg: uint32Buffer,
    bg: uint32Buffer,
  })
  .refine(
    ({ cols, rows, chars, fg, bg }) =>
      [chars, fg, bg].every((buffer) => buffer.length === cols * rows),
    "buffers must have cols * rows elements",
  );

const gridShapeSchema = z.object({
  cols: positiveInt,
  rows: positiveInt,
  aspect: z.number().positive().finite(),
});

const paramValuesSchema = z.record(z.string(), z.union([z.number(), z.boolean(), z.string()]));

const runtimeErrorSchema = z.object({
  message: z.string(),
  line: z.number().int().positive().nullable(),
});

const frameOutcomeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("drawn") }),
  z.object({ kind: z.literal("frame-failed"), error: runtimeErrorSchema }),
  z.object({ kind: z.literal("setup-failed"), error: runtimeErrorSchema }),
]);

export const hostMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("load"),
    code: z.string(),
    shape: gridShapeSchema,
    colors: z.object({ fg: colorValue, bg: colorValue }),
    params: paramValuesSchema,
  }),
  z.object({
    type: z.literal("frame"),
    id: z.number().int().nonnegative(),
    elapsed: z.number().nonnegative().finite(),
    aspect: z.number().positive().finite(),
    params: paramValuesSchema,
    restart: z.boolean(),
    buffers: gridBuffersSchema,
  }),
]);

export const workerMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ready") }),
  z.object({ type: z.literal("loaded") }),
  z.object({ type: z.literal("load-failed"), error: runtimeErrorSchema }),
  z.object({
    type: z.literal("frame"),
    id: z.number().int().nonnegative(),
    buffers: gridBuffersSchema,
    outcome: frameOutcomeSchema,
    warnings: z.array(z.string()),
  }),
]);

export type GridShape = z.infer<typeof gridShapeSchema>;
export type RuntimeError = z.infer<typeof runtimeErrorSchema>;
export type FrameOutcome = z.infer<typeof frameOutcomeSchema>;
export type HostMessage = z.infer<typeof hostMessageSchema>;
export type WorkerMessage = z.infer<typeof workerMessageSchema>;
