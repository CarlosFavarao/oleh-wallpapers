import { z } from "../zod";

const colorValue = z.number().int().min(0).max(0xffffff);
const positiveInt = z.number().int().positive();

const uint32Buffer = z.custom<Uint32Array<ArrayBuffer>>(
  (value) => value instanceof Uint32Array && value.buffer instanceof ArrayBuffer,
  "must be a Uint32Array",
);

const BYTES_PER_CELL = Uint32Array.BYTES_PER_ELEMENT;
export const MAX_MESSAGE_LENGTH = 1000;
export const MAX_UNCAUGHT_REPORTS = 20;
export const MAX_WARNINGS = 20;
const MAX_WARNING_LENGTH = 300;

type GridArrays = {
  cols: number;
  rows: number;
  chars: Uint32Array<ArrayBuffer>;
  fg: Uint32Array<ArrayBuffer>;
  bg: Uint32Array<ArrayBuffer>;
};

export function hasWellFormedBuffers({ cols, rows, chars, fg, bg }: GridArrays): boolean {
  const arrays = [chars, fg, bg];
  const storage = new Set(arrays.map((array) => array.buffer));
  return (
    storage.size === 3 &&
    arrays.every(
      (array) =>
        Reflect.get(array.buffer, "resizable") !== true &&
        array.byteOffset === 0 &&
        array.byteLength === cols * rows * BYTES_PER_CELL &&
        array.buffer.byteLength === array.byteLength,
    )
  );
}

const gridBuffersSchema = z
  .strictObject({
    cols: positiveInt,
    rows: positiveInt,
    chars: uint32Buffer,
    fg: uint32Buffer,
    bg: uint32Buffer,
  })
  .refine(
    hasWellFormedBuffers,
    "buffers must be three separate fixed-size ArrayBuffers of cols * rows elements",
  );

const gridShapeSchema = z.object({
  cols: positiveInt,
  rows: positiveInt,
  aspect: z.number().positive().finite(),
});

const paramValuesSchema = z.record(z.string(), z.union([z.number(), z.boolean(), z.string()]));

const runtimeErrorSchema = z.strictObject({
  message: z.string().max(MAX_MESSAGE_LENGTH),
  line: z.number().int().positive().nullable(),
});

const boundedWarnings = z
  .custom<unknown[]>(
    (value) =>
      Array.isArray(value) &&
      value.length <= MAX_WARNINGS &&
      Object.keys(value).length === value.length,
  )
  .pipe(z.array(z.string().max(MAX_WARNING_LENGTH)));

const frameOutcomeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("drawn") }),
  z.strictObject({ kind: z.literal("frame-failed"), error: runtimeErrorSchema }),
  z.strictObject({ kind: z.literal("setup-failed"), error: runtimeErrorSchema }),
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
  z.strictObject({ type: z.literal("ready") }),
  z.strictObject({ type: z.literal("loaded") }),
  z.strictObject({ type: z.literal("load-failed"), error: runtimeErrorSchema }),
  z.strictObject({
    type: z.literal("frame"),
    id: z.number().int().nonnegative(),
    buffers: gridBuffersSchema,
    outcome: frameOutcomeSchema,
    warnings: boundedWarnings,
  }),
  z.strictObject({ type: z.literal("uncaught"), message: z.string().max(MAX_MESSAGE_LENGTH) }),
]);

export type GridShape = z.infer<typeof gridShapeSchema>;
export type RuntimeError = z.infer<typeof runtimeErrorSchema>;
export type FrameOutcome = z.infer<typeof frameOutcomeSchema>;
export type HostMessage = z.infer<typeof hostMessageSchema>;
export type WorkerMessage = z.infer<typeof workerMessageSchema>;
