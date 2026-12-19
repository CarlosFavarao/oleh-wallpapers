import { assert, describe, expect, it } from "vitest";
import { createGridBuffers } from "../grid-buffers";
import { hostMessageSchema, workerMessageSchema } from "./protocol";

const buffers = createGridBuffers({ cols: 4, rows: 3 });

const load = {
  type: "load",
  code: "export function main() {}",
  shape: { cols: 4, rows: 3, aspect: 0.5 },
  colors: { fg: 0xffffff, bg: 0 },
  params: { speed: 1, trails: true, tint: 0x7fd4ff, style: "thin" },
};

const frame = {
  type: "frame",
  id: 7,
  elapsed: 0.016,
  aspect: 0.5,
  params: { speed: 1 },
  restart: false,
  buffers,
};

describe("hostMessageSchema", () => {
  it("accepts load and frame messages", () => {
    expect(hostMessageSchema.safeParse(load).success).toBe(true);
    expect(hostMessageSchema.safeParse(frame).success).toBe(true);
  });

  it("keeps the typed arrays by identity", () => {
    const result = hostMessageSchema.safeParse(frame);
    assert(result.success);
    assert(result.data.type === "frame");
    expect(result.data.buffers.chars).toBe(buffers.chars);
  });

  it.each([
    ["an unknown type", { ...frame, type: "resize" }],
    ["a non-object", "frame"],
    ["a negative elapsed", { ...frame, elapsed: -1 }],
    ["a NaN elapsed", { ...frame, elapsed: Number.NaN }],
    ["a missing restart", { ...frame, restart: undefined }],
    ["a color above 24 bits", { ...load, colors: { fg: 0x1000000, bg: 0 } }],
    ["an object param", { ...frame, params: { speed: { nested: 1 } } }],
    ["a zero-column shape", { ...load, shape: { cols: 0, rows: 3, aspect: 0.5 } }],
  ])("rejects %s", (_name, message) => {
    expect(hostMessageSchema.safeParse(message).success).toBe(false);
  });

  it("rejects buffers that are not Uint32Array", () => {
    const plain = { ...frame, buffers: { ...buffers, chars: new Uint8Array(12) } };
    expect(hostMessageSchema.safeParse(plain).success).toBe(false);
    const arrays = { ...frame, buffers: { ...buffers, fg: Array.from({ length: 12 }, () => 0) } };
    expect(hostMessageSchema.safeParse(arrays).success).toBe(false);
  });

  it("rejects buffers whose length is not cols * rows, in any of the three", () => {
    for (const key of ["chars", "fg", "bg"] as const) {
      const wrong = { ...frame, buffers: { ...buffers, [key]: new Uint32Array(11) } };
      expect(hostMessageSchema.safeParse(wrong).success).toBe(false);
    }
  });

  it("rejects shared memory buffers", () => {
    const shared = new Uint32Array(new SharedArrayBuffer(48));
    const message = { ...frame, buffers: { ...buffers, chars: shared } };
    expect(hostMessageSchema.safeParse(message).success).toBe(false);
  });
});

describe("workerMessageSchema", () => {
  const error = { message: "boom", line: 3 };

  it.each([
    ["ready", { type: "ready" }],
    ["loaded", { type: "loaded" }],
    ["load-failed", { type: "load-failed", error }],
    ["load-failed without a line", { type: "load-failed", error: { message: "x", line: null } }],
    ["frame drawn", { type: "frame", id: 1, buffers, outcome: { kind: "drawn" }, warnings: ["w"] }],
    [
      "frame-failed",
      { type: "frame", id: 1, buffers, outcome: { kind: "frame-failed", error }, warnings: [] },
    ],
    [
      "setup-failed",
      { type: "frame", id: 1, buffers, outcome: { kind: "setup-failed", error }, warnings: [] },
    ],
  ])("accepts %s", (_name, message) => {
    expect(workerMessageSchema.safeParse(message).success).toBe(true);
  });

  it.each([
    ["an unknown type", { type: "pong" }],
    ["a load-failed without error", { type: "load-failed" }],
    ["an unknown outcome", { type: "frame", id: 1, buffers, outcome: { kind: "x" }, warnings: [] }],
    ["a frame without warnings", { type: "frame", id: 1, buffers, outcome: { kind: "drawn" } }],
    ["a line of zero", { type: "load-failed", error: { message: "x", line: 0 } }],
  ])("rejects %s", (_name, message) => {
    expect(workerMessageSchema.safeParse(message).success).toBe(false);
  });
});
