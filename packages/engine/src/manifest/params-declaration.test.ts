import { assert, describe, expect, it } from "vitest";
import { type Manifest, parseManifest } from "./manifest";
import { paramsDeclaration } from "./params-declaration";

function manifestWith(params: Record<string, unknown>): Manifest {
  const result = parseManifest({
    apiVersion: 1,
    id: "demo",
    name: "Demo",
    version: "1.0.0",
    author: "Me",
    params,
  });
  assert(result.ok, "expected the manifest to be accepted");
  return result.value;
}

function withParams(params: Record<string, unknown>): Manifest {
  const manifest = manifestWith({});
  return { ...manifest, params: params as Manifest["params"] };
}

describe("paramsDeclaration", () => {
  it("returns an empty string without params", () => {
    expect(paramsDeclaration(manifestWith({}))).toBe("");
  });

  it("maps every param type", () => {
    const manifest = manifestWith({
      speed: { type: "number", label: "Speed", min: 0, max: 1, default: 0.5 },
      tint: { type: "color", label: "Tint", default: "#ffffff" },
      trail: { type: "boolean", label: "Trail", default: true },
      mode: { type: "select", label: "Mode", options: ["a", "b"], default: "a" },
    });
    expect(paramsDeclaration(manifest)).toBe(
      [
        "interface Params {",
        "  readonly speed: number;",
        "  readonly tint: number;",
        "  readonly trail: boolean;",
        '  readonly mode: "a" | "b";',
        "}",
        "",
      ].join("\n"),
    );
  });

  it("escapes select options", () => {
    const manifest = manifestWith({
      mode: { type: "select", label: "Mode", options: ['a"b', "c\\d"], default: "c\\d" },
    });
    expect(paramsDeclaration(manifest)).toContain('readonly mode: "a\\"b" | "c\\\\d";');
  });

  it("quotes keys that are not identifiers", () => {
    const boolean = { type: "boolean", label: "X", default: true };
    const declaration = paramsDeclaration(
      withParams({ 'a"b': boolean, "with space": boolean, ["__proto__"]: boolean }),
    );
    expect(declaration).toContain('readonly "a\\"b": boolean;');
    expect(declaration).toContain('readonly "with space": boolean;');
    expect(declaration).toContain("readonly __proto__: boolean;");
  });

  it("keeps hostile select options inside their string literals", () => {
    const options = ["line\nbreak", "\u2028separator", "", "*/ } interface Evil {} /*"];
    const declaration = paramsDeclaration(
      manifestWith({ mode: { type: "select", label: "Mode", options, default: "" } }),
    );
    expect(declaration).toBe(
      `interface Params {\n  readonly mode: ${options.map((option) => JSON.stringify(option)).join(" | ")};\n}\n`,
    );
    expect(declaration.split("\n")).toHaveLength(4);
  });
});
