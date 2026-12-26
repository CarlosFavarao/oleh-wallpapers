import { deflateSync, strToU8, zipSync } from "fflate";
import { assert, describe, expect, it, onTestFinished, vi } from "vitest";
import { type Graph, parseGraph } from "../graph/graph";
import { SPEC_EXAMPLE_GRAPH } from "../graph/spec-example.fixture";
import { readPackage, type WallpaperPackage, writePackage } from "./package";
import { packageLimitMessage } from "./unpack";

const manifest = {
  apiVersion: 1,
  id: "plasma",
  name: "Plasma",
  version: "1.0.0",
  author: "Me",
  params: {},
};
const MB = 1024 * 1024;

function zip(files: Record<string, Uint8Array | string>): Uint8Array {
  const entries = Object.entries(files).map(([name, data]) => [
    name,
    typeof data === "string" ? strToU8(data) : data,
  ]);
  return zipSync(Object.fromEntries(entries));
}

function valid(extra: Record<string, Uint8Array | string> = {}) {
  return {
    "manifest.json": JSON.stringify(manifest),
    "main.js": "export function main() {}",
    ...extra,
  };
}

function rejection(bytes: Uint8Array) {
  const result = readPackage(bytes);
  assert(!result.ok, "expected the package to be rejected");
  return result.error;
}

function renameEntry(zipped: Uint8Array, from: string, to: string): Uint8Array {
  const copy = zipped.slice();
  const a = strToU8(from);
  const b = strToU8(to);
  for (let i = 0; i + a.length <= copy.length; i++) {
    if (a.every((byte, k) => copy[i + k] === byte)) copy.set(b, i);
  }
  return copy;
}

const LOCAL_HEADER = 0x04034b50;
const CENTRAL_HEADER = 0x02014b50;

function patchEntry(
  zipped: Uint8Array,
  name: string,
  patch: (view: DataView, localOffset: number, centralOffset: number | null) => void,
): Uint8Array {
  const copy = zipped.slice();
  const view = new DataView(copy.buffer);
  const wanted = strToU8(name);
  const matches = (at: number, nameLength: number) =>
    nameLength === wanted.length && wanted.every((byte, k) => copy[at + k] === byte);
  let local = -1;
  for (let i = 0; i + 46 < copy.length; i++) {
    if (view.getUint32(i, true) === LOCAL_HEADER && matches(i + 30, view.getUint16(i + 26, true))) {
      local = i;
    }
    if (
      view.getUint32(i, true) === CENTRAL_HEADER &&
      matches(i + 46, view.getUint16(i + 28, true))
    ) {
      patch(view, local, i);
    }
  }
  return copy;
}

function declareSize(zipped: Uint8Array, name: string, size: number): Uint8Array {
  return patchEntry(zipped, name, (view, local, central) => {
    view.setUint32(local + 22, size, true);
    if (central !== null) view.setUint32(central + 24, size, true);
  });
}

describe("readPackage", () => {
  it("reads a package with only the required files", () => {
    const result = readPackage(zip(valid()));
    assert(result.ok);
    expect(result.value.manifest.id).toBe("plasma");
    expect(result.value.code).toBe("export function main() {}");
    expect(result.value.preview).toBeUndefined();
    expect(result.value.readme).toBeUndefined();
  });

  it("reads the optional files", () => {
    const preview = new Uint8Array([1, 2, 3]);
    const result = readPackage(zip(valid({ "preview.webp": preview, "README.md": "# Hi" })));
    assert(result.ok);
    expect(result.value.preview).toEqual(preview);
    expect(result.value.readme).toBe("# Hi");
  });

  it("rejects path traversal", () => {
    const errors = rejection(zip(valid({ "../evil.js": "x" })));
    expect(errors.some((e) => e.file === "../evil.js")).toBe(true);
  });

  it("rejects absolute paths", () => {
    const errors = rejection(zip(valid({ "/main.js": "x" })));
    expect(errors.some((e) => e.file === "/main.js")).toBe(true);
  });

  it("tells the author to put files at the root of the zip", () => {
    const errors = rejection(zip({ "plasma/manifest.json": "{}", "plasma/main.js": "x" }));
    expect(errors.some((e) => e.message.includes("root of the zip"))).toBe(true);
  });

  it("rejects extra files and folders", () => {
    expect(rejection(zip(valid({ "extra.txt": "x" }))).some((e) => e.file === "extra.txt")).toBe(
      true,
    );
    expect(
      rejection(zip(valid({ "assets/": new Uint8Array() }))).some((e) => e.file === "assets/"),
    ).toBe(true);
  });

  it("rejects repeated names", () => {
    const bytes = renameEntry(zip(valid({ "main.jx": "y" })), "main.jx", "main.js");
    expect(rejection(bytes).some((e) => e.message.includes("more than once"))).toBe(true);
  });

  it("never unpacks an entry it rejects", () => {
    const repeated = renameEntry(zip(valid({ "main.jx": "y" })), "main.jx", "main.js");
    const corrupted = patchEntry(repeated, "main.js", (view, local) => {
      view.setUint8(local + 30 + "main.js".length, 0xff);
    });
    expect(rejection(corrupted).map((e) => e.message)).toEqual([
      '"main.js" appears more than once',
    ]);
  });

  it("requires manifest.json and main.js", () => {
    expect(rejection(zip({ "main.js": "x" })).map((e) => e.file)).toContain("manifest.json");
    expect(
      rejection(zip({ "manifest.json": JSON.stringify(manifest) })).map((e) => e.file),
    ).toContain("main.js");
  });

  it("rejects a package above 5 MB", () => {
    const errors = rejection(new Uint8Array(5 * MB + 1));
    expect(errors[0]?.file).toBeNull();
  });

  it("rejects main.js above 1 MB", () => {
    const errors = rejection(zip(valid({ "main.js": "a".repeat(MB + 1) })));
    expect(errors.some((e) => e.file === "main.js")).toBe(true);
  });

  it("accepts main.js of exactly 1 MB", () => {
    expect(readPackage(zip(valid({ "main.js": "a".repeat(MB) }))).ok).toBe(true);
  });

  it("rejects preview.webp above 512 KB", () => {
    const errors = rejection(zip(valid({ "preview.webp": new Uint8Array(512 * 1024 + 1) })));
    expect(errors.some((e) => e.file === "preview.webp")).toBe(true);
  });

  it("rejects an unpacked total above 5 MB", () => {
    const files = valid({ "main.js": "a".repeat(MB), "README.md": "b".repeat(4 * MB) });
    expect(rejection(zip(files)).some((e) => e.message.includes("unpacked size"))).toBe(true);
  });

  it("rejects stored data whose declared size is smaller than the real one", () => {
    const stored = zipSync(
      {
        "manifest.json": strToU8(JSON.stringify(manifest)),
        "main.js": new Uint8Array(4 * MB).fill(97),
      },
      { level: 0 },
    );
    const errors = rejection(declareSize(stored, "main.js", 10));
    expect(errors.some((e) => e.file === "main.js")).toBe(true);
  });

  it("limits the number of reported errors", () => {
    const files: Record<string, string> = valid() as Record<string, string>;
    for (let i = 0; i < 1000; i++) files[`extra${i}.txt`] = "x";
    expect(rejection(zip(files))).toHaveLength(20);
  });

  it("rejects deflate data that does not match its declared size", () => {
    const deflated = zip(valid({ "main.js": "a".repeat(1000) }));
    expect(rejection(declareSize(deflated, "main.js", 10))).toEqual([
      { file: "main.js", message: "declares a size that differs from its data" },
    ]);
  });

  it("stops unpacking when the real content passes the limit", () => {
    const endlessBlock = new Uint8Array(4 * MB);
    endlessBlock.set(deflateSync(new Uint8Array(8 * MB), { level: 9 }).subarray(0, 200));
    const stored = zipSync(
      { "manifest.json": strToU8(JSON.stringify(manifest)), "main.js": endlessBlock },
      { level: 0 },
    );
    const bomb = patchEntry(stored, "main.js", (view, local) => view.setUint16(local + 8, 8, true));
    expect(rejection(declareSize(bomb, "main.js", 10))).toEqual([
      { file: "main.js", message: "is larger than the 1 MB limit" },
    ]);
  });

  it("gives up on a package that takes too long to unpack", () => {
    let now = 0;
    const clock = vi.spyOn(performance, "now").mockImplementation(() => {
      now += 2000;
      return now;
    });
    onTestFinished(() => clock.mockRestore());
    const stored = zipSync(
      { "manifest.json": strToU8(JSON.stringify(manifest)), "main.js": new Uint8Array(8192) },
      { level: 0 },
    );
    expect(rejection(stored)).toEqual([{ file: null, message: "takes too long to unpack" }]);
  });

  it("rejects corrupted deflate data", () => {
    const corrupted = patchEntry(zip(valid()), "main.js", (view, local) => {
      view.setUint8(local + 30 + "main.js".length, 0xff);
    });
    expect(rejection(corrupted)).toEqual([{ file: "main.js", message: "has corrupted data" }]);
  });

  it("rejects an unsupported compression method", () => {
    const deflate64 = patchEntry(zip(valid()), "main.js", (view, local) => {
      view.setUint16(local + 8, 9, true);
    });
    expect(rejection(deflate64)).toEqual([
      { file: "main.js", message: "uses an unsupported compression method" },
    ]);
  });

  it("rejects a truncated zip", () => {
    const whole = zip(valid());
    expect(rejection(whole.subarray(0, 60))).toEqual([
      { file: null, message: "not a valid zip file" },
    ]);
  });

  it("rejects a manifest with a huge number of params", () => {
    const params = Object.fromEntries(Array.from({ length: 200_000 }, (_, i) => [`k${i}`, 1]));
    const files = valid({ "manifest.json": JSON.stringify({ ...manifest, params }) });
    expect(rejection(zip(files))).toContainEqual({
      file: "manifest.json",
      message: "params: must have at most 16 parameters",
    });
  });

  it("rejects invalid JSON in the manifest", () => {
    const errors = rejection(zip(valid({ "manifest.json": "{nope" })));
    expect(errors[0]?.file).toBe("manifest.json");
  });

  it("rejects an invalid manifest with the field path", () => {
    const bad = { ...manifest, render: { fps: 1000 } };
    const errors = rejection(zip(valid({ "manifest.json": JSON.stringify(bad) })));
    expect(errors.every((e) => e.file === "manifest.json")).toBe(true);
    expect(errors.some((e) => e.message.startsWith("render.fps: "))).toBe(true);
  });

  it("reads graph.json and parses it", () => {
    const result = readPackage(zip(valid({ "graph.json": JSON.stringify(SPEC_EXAMPLE_GRAPH) })));
    assert(result.ok);
    expect(result.value.graph?.nodes).toHaveLength(8);
  });

  it("leaves graph out of a package without graph.json", () => {
    const result = readPackage(zip(valid()));
    assert(result.ok);
    expect("graph" in result.value).toBe(false);
  });

  it("rejects graph.json above 256 KB and accepts exactly 256 KB", () => {
    const json = JSON.stringify(SPEC_EXAMPLE_GRAPH);
    const padded = (size: number) => json + " ".repeat(size - json.length);
    const tooLarge = rejection(zip(valid({ "graph.json": padded(256 * 1024 + 1) })));
    expect(tooLarge).toEqual([{ file: "graph.json", message: "is larger than the 256 KB limit" }]);
    const exact = readPackage(zip(valid({ "graph.json": padded(256 * 1024) })));
    expect(exact.ok).toBe(true);
  });

  it("accepts a graph with a wiring error, as the spec says", () => {
    const wrongType = structuredClone(SPEC_EXAMPLE_GRAPH);
    wrongType.edges.push({ from: { node: "cell", port: "x" }, to: { node: "out", port: "bg" } });
    const result = readPackage(zip(valid({ "graph.json": JSON.stringify(wrongType) })));
    assert(result.ok);
    expect(result.value.graph?.edges).toHaveLength(9);
  });

  it("rejects a graph with a null node", () => {
    const errors = rejection(
      zip(valid({ "graph.json": '{"graphVersion":1,"nodes":[null],"edges":[]}' })),
    );
    expect(errors.every((e) => e.file === "graph.json")).toBe(true);
    expect(errors.length).toBeGreaterThan(0);
  });

  it("rejects invalid JSON in graph.json", () => {
    const errors = rejection(zip(valid({ "graph.json": "{nope" })));
    expect(errors[0]?.file).toBe("graph.json");
    expect(errors[0]?.message).toContain("is not valid JSON");
  });

  it("rejects an invalid graph with the file and the field path", () => {
    const bad = { ...SPEC_EXAMPLE_GRAPH, graphVersion: 3 };
    const errors = rejection(zip(valid({ "graph.json": JSON.stringify(bad) })));
    expect(errors).toEqual([{ file: "graph.json", message: "graphVersion: must be 1 or 2" }]);
  });

  it("reports manifest and graph errors together", () => {
    const errors = rejection(
      zip(valid({ "manifest.json": JSON.stringify({ ...manifest, id: "X" }), "graph.json": "[]" })),
    );
    expect(errors.map((e) => e.file).sort()).toEqual(["graph.json", "manifest.json"]);
  });

  it("rejects invalid UTF-8 in text files", () => {
    const invalid = new Uint8Array([0xff, 0xfe, 0x41]);
    const errors = rejection(zip(valid({ "main.js": invalid, "README.md": invalid })));
    expect(errors.map((e) => e.file).sort()).toEqual(["README.md", "main.js"]);
  });

  it("never throws on bytes that are not a zip", () => {
    const random = new Uint8Array(2048).map((_, i) => (i * 37 + 11) % 256);
    for (const bytes of [new Uint8Array(), random, strToU8("PK\x03\x04garbage")]) {
      expect(rejection(bytes)).toHaveLength(1);
    }
  });
});

function writeRejection(pkg: WallpaperPackage) {
  const result = writePackage(pkg);
  assert(!result.ok, "expected the package to be refused");
  return result.error;
}

function written(pkg: WallpaperPackage) {
  const result = writePackage(pkg);
  assert(result.ok, "expected the package to be written");
  return result.value;
}

describe("writePackage", () => {
  it("round-trips without optional files", () => {
    const original: WallpaperPackage = { manifest: readManifest(), code: "export const x = 1;" };
    const result = readPackage(written(original));
    assert(result.ok);
    expect(result.value).toEqual(original);
  });

  it("round-trips the graph", () => {
    const parsed = parseGraph(SPEC_EXAMPLE_GRAPH);
    assert(parsed.ok);
    const original: WallpaperPackage = {
      manifest: readManifest(),
      code: "export const x = 1;",
      graph: parsed.value,
    };
    const result = readPackage(written(original));
    assert(result.ok);
    expect(result.value.graph).toEqual(parsed.value);
    expect(result.value).toEqual(original);
  });

  it("refuses a graph above 256 KB with the message readPackage gives", () => {
    const huge = {
      ...SPEC_EXAMPLE_GRAPH,
      nodes: [
        { id: "a", type: "char", position: { x: 0, y: 0 }, values: { value: "x".repeat(300_000) } },
      ],
    } as unknown as Graph;
    const result = writePackage({ manifest: readManifest(), code: "", graph: huge });
    assert(!result.ok);
    expect(result.error).toEqual([
      { file: "graph.json", message: "is larger than the 256 KB limit" },
    ]);
  });

  it("round-trips with optional files", () => {
    const original: WallpaperPackage = {
      manifest: readManifest(),
      code: "export const x = 1;",
      preview: new Uint8Array([9, 8, 7]),
      readme: "# Plasma\nçã",
    };
    const result = readPackage(written(original));
    assert(result.ok);
    expect(result.value).toEqual(original);
  });

  it("returns bytes that can go straight into a Blob", () => {
    const preview = new Uint8Array([9, 8, 7]);
    const bytes = written({ manifest: readManifest(), code: "x", preview });
    const read = readPackage(bytes);
    assert(read.ok && read.value.preview);
    expect(new Blob([bytes]).size).toBe(bytes.byteLength);
    expect(new Blob([read.value.preview]).size).toBe(3);
  });

  it("refuses main.js above 1 MB with the message readPackage gives", () => {
    const pkg = { manifest: readManifest(), code: "a".repeat(MB + 1) };
    const errors = writeRejection(pkg);
    expect(errors).toEqual([{ file: "main.js", message: "is larger than the 1 MB limit" }]);
    expect(rejection(zip(valid({ "main.js": pkg.code })))).toEqual(errors);
  });

  it("writes main.js of exactly 1 MB", () => {
    expect(writePackage({ manifest: readManifest(), code: "a".repeat(MB) }).ok).toBe(true);
  });

  it("refuses preview.webp above 512 KB", () => {
    const preview = new Uint8Array(512 * 1024 + 1);
    expect(writeRejection({ manifest: readManifest(), code: "x", preview })).toEqual([
      { file: "preview.webp", message: "is larger than the 512 KB limit" },
    ]);
  });

  it("refuses an unpacked total above 5 MB", () => {
    const pkg = {
      manifest: readManifest(),
      code: "a".repeat(MB),
      readme: "b".repeat(4 * MB),
    };
    const errors = writeRejection(pkg);
    expect(errors).toEqual([{ file: "README.md", message: "unpacked size exceeds 5 MB" }]);
    expect(
      rejection(zip(valid({ "main.js": pkg.code, "README.md": pkg.readme }))).map((e) => e.message),
    ).toContain(errors[0]?.message);
  });

  it("reports the unpacked total once, at the file that crosses it", () => {
    const bloated = { ...readManifest(), name: "a".repeat(4 * MB + 512 * 1024) };
    const errors = writeRejection({
      manifest: bloated,
      code: "a".repeat(MB),
      preview: new Uint8Array(100 * 1024),
      readme: "b",
    });
    expect(errors).toEqual([{ file: "main.js", message: "unpacked size exceeds 5 MB" }]);
  });

  it("reports every file that is over its limit", () => {
    const errors = writeRejection({
      manifest: readManifest(),
      code: "a".repeat(MB + 1),
      preview: new Uint8Array(512 * 1024 + 1),
    });
    expect(errors.map((e) => e.file)).toEqual(["main.js", "preview.webp"]);
  });

  it("uses the zip limit readPackage applies", () => {
    const message = "package is larger than the 5 MB limit";
    expect(packageLimitMessage(5 * MB + 1)).toBe(message);
    expect(packageLimitMessage(5 * MB)).toBeNull();
    expect(rejection(new Uint8Array(5 * MB + 1))).toEqual([{ file: null, message }]);
  });
});

function readManifest() {
  const result = readPackage(zip(valid()));
  assert(result.ok);
  return result.value.manifest;
}
