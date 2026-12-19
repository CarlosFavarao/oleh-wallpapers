import { assert, describe, expect, it } from "vitest";
import { type Manifest, parseManifest, resolveParams } from "./manifest";

const manifest: Manifest = (() => {
  const result = parseManifest({
    apiVersion: 1,
    id: "demo",
    name: "Demo",
    version: "1.0.0",
    author: "Me",
    params: {
      speed: { type: "number", label: "S", min: 0.1, max: 3, default: 1 },
      trails: { type: "boolean", label: "T", default: true },
      tint: { type: "color", label: "C", default: "#7fd4ff" },
      style: { type: "select", label: "St", options: ["thin", "heavy"], default: "thin" },
      constructor: { type: "boolean", label: "K", default: false },
    },
  });
  assert(result.ok);
  return result.value;
})();

const defaults = { speed: 1, trails: true, tint: 0x7fd4ff, style: "thin", constructor: false };

describe("resolveParams", () => {
  it("returns defaults, with colors as numbers, when there are no overrides", () => {
    expect(resolveParams(manifest, {})).toEqual(defaults);
  });

  it("applies valid overrides", () => {
    const values = resolveParams(manifest, {
      speed: 2.5,
      trails: false,
      tint: "#fa0",
      style: "heavy",
    });
    expect(values).toEqual({
      ...defaults,
      speed: 2.5,
      trails: false,
      tint: 0xffaa00,
      style: "heavy",
    });
  });

  it("accepts overrides on the limits", () => {
    expect(resolveParams(manifest, { speed: 3 }).speed).toBe(3);
    expect(resolveParams(manifest, { speed: 0.1 }).speed).toBe(0.1);
  });

  it("falls back to the default for invalid overrides", () => {
    const values = resolveParams(manifest, {
      speed: 99,
      trails: "yes",
      tint: "red",
      style: "bold",
    });
    expect(values).toEqual(defaults);
  });

  it("rejects wrong types and non-finite numbers", () => {
    expect(resolveParams(manifest, { speed: "2" }).speed).toBe(1);
    expect(resolveParams(manifest, { speed: Number.NaN }).speed).toBe(1);
    expect(resolveParams(manifest, { tint: 0x123456 }).tint).toBe(0x7fd4ff);
    expect(resolveParams(manifest, { style: null }).style).toBe("thin");
  });

  it("ignores unknown overrides", () => {
    const values = resolveParams(manifest, { ghost: 1 });
    expect(values).toEqual(defaults);
    expect(Object.keys(values).sort()).toEqual(Object.keys(defaults).sort());
  });

  it("does not read inherited properties of overrides", () => {
    expect(resolveParams(manifest, {}).constructor).toBe(false);
    expect(resolveParams(manifest, { constructor: true }).constructor).toBe(true);
  });

  it("returns a value for every manifest param when there are none", () => {
    const empty = parseManifest({
      apiVersion: 1,
      id: "ab",
      name: "N",
      version: "1.0.0",
      author: "A",
    });
    assert(empty.ok);
    expect(resolveParams(empty.value, { a: 1 })).toEqual({});
  });
});
