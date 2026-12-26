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
  sprites: [],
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

const spriteFixture = {
  name: "fish",
  width: 2,
  height: 2,
  chars: new Uint32Array(4),
  fg: new Int32Array(4),
  bg: new Int32Array(4).fill(-1),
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

  it("accepts well-formed sprites in load", () => {
    const result = hostMessageSchema.safeParse({ ...load, sprites: [spriteFixture] });
    assert(result.success);
    assert(result.data.type === "load");
    expect(result.data.sprites[0]?.chars).toBe(spriteFixture.chars);
  });

  it.each([
    ["a missing sprites list", { ...load, sprites: undefined }],
    ["a short chars array", { ...spriteFixture, chars: new Uint32Array(3) }],
    ["a long fg array", { ...spriteFixture, fg: new Int32Array(5) }],
    ["a short bg array", { ...spriteFixture, bg: new Int32Array(1) }],
    ["a plain array for chars", { ...spriteFixture, chars: [0, 0, 0, 0] }],
    ["an unsigned fg array", { ...spriteFixture, fg: new Uint32Array(4) }],
    ["an uppercase name", { ...spriteFixture, name: "Fish" }],
    ["a name with a dot", { ...spriteFixture, name: "fish.json" }],
    ["a 33 character name", { ...spriteFixture, name: "a".repeat(33) }],
    ["a zero width", { ...spriteFixture, width: 0, chars: new Uint32Array(0) }],
    ["a width above 400", { ...spriteFixture, width: 401, height: 1 }],
    ["a fractional height", { ...spriteFixture, height: 1.5 }],
    ["an extra key", { ...spriteFixture, extra: 1 }],
    [
      "a code point above the BMP",
      { ...spriteFixture, chars: new Uint32Array([0x10000, 0, 0, 0]) },
    ],
    ["a fg below -1", { ...spriteFixture, fg: new Int32Array([-2, 0, 0, 0]) }],
    ["a bg above 0xffffff", { ...spriteFixture, bg: new Int32Array([0x1000000, 0, 0, 0]) }],
  ])("rejects a load with %s", (_name, override) => {
    const sprites = "type" in override ? undefined : [override];
    const message = "type" in override ? override : { ...load, sprites };
    expect(hostMessageSchema.safeParse(message).success).toBe(false);
  });

  it("rejects duplicate sprite names and more than 32 sprites", () => {
    const duplicate = { ...load, sprites: [spriteFixture, spriteFixture] };
    expect(hostMessageSchema.safeParse(duplicate).success).toBe(false);
    const many = Array.from({ length: 33 }, (_, i) => ({ ...spriteFixture, name: `s${i}` }));
    expect(hostMessageSchema.safeParse({ ...load, sprites: many }).success).toBe(false);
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

  it("rejects buffers that share one ArrayBuffer", () => {
    const storage = new ArrayBuffer(144);
    const view = (offset: number) => new Uint32Array(storage, offset, 12);
    const shared = { ...buffers, chars: view(0), fg: view(48), bg: view(96) };
    expect(hostMessageSchema.safeParse({ ...frame, buffers: shared }).success).toBe(false);
    const same = { ...buffers, fg: buffers.chars };
    expect(hostMessageSchema.safeParse({ ...frame, buffers: same }).success).toBe(false);
  });

  it("rejects resizable buffers and buffers larger than their view", () => {
    const resizable = new Uint32Array(Reflect.construct(ArrayBuffer, [48, { maxByteLength: 96 }]));
    expect(
      hostMessageSchema.safeParse({ ...frame, buffers: { ...buffers, chars: resizable } }).success,
    ).toBe(false);
    const roomy = new Uint32Array(new ArrayBuffer(96), 0, 12);
    expect(
      hostMessageSchema.safeParse({ ...frame, buffers: { ...buffers, bg: roomy } }).success,
    ).toBe(false);
  });

  it("rejects detached buffers", () => {
    const detached = createGridBuffers({ cols: 4, rows: 3 });
    structuredClone(detached.chars.buffer, { transfer: [detached.chars.buffer] });
    expect(hostMessageSchema.safeParse({ ...frame, buffers: detached }).success).toBe(false);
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
    ["uncaught", { type: "uncaught", message: "boom" }],
    [
      "twenty warnings of 300 characters",
      {
        type: "frame",
        id: 1,
        buffers,
        outcome: { kind: "drawn" },
        warnings: Array.from({ length: 20 }, () => "w".repeat(300)),
      },
    ],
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
    ["an uncaught without a message", { type: "uncaught" }],
    ["an uncaught message over 1000 characters", { type: "uncaught", message: "x".repeat(1001) }],
    [
      "an error message over 1000 characters",
      { type: "load-failed", error: { message: "x".repeat(1001), line: null } },
    ],
    [
      "21 warnings",
      {
        type: "frame",
        id: 1,
        buffers,
        outcome: { kind: "drawn" },
        warnings: Array.from({ length: 21 }, () => "w"),
      },
    ],
    [
      "a warning over 300 characters",
      { type: "frame", id: 1, buffers, outcome: { kind: "drawn" }, warnings: ["w".repeat(301)] },
    ],
    ["a line of zero", { type: "load-failed", error: { message: "x", line: 0 } }],
  ])("rejects %s", (_name, message) => {
    expect(workerMessageSchema.safeParse(message).success).toBe(false);
  });
});
