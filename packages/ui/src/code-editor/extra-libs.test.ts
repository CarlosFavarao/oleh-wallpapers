import { parseManifest } from "@oleh-wallpapers/engine";
import realApiTypes from "@oleh-wallpapers/engine/wallpaper-api.d.ts?raw";
import { describe, expect, it } from "vitest";
import { apiLibs, paramsLib } from "./extra-libs";

const API = `type Cell = { x: number };
interface Params {
  readonly [key: string]: unknown;
}
`;

function manifestWith(params: Record<string, unknown>) {
  const result = parseManifest({
    apiVersion: 1,
    id: "demo",
    name: "Demo",
    version: "1.0.0",
    author: "Someone",
    params,
  });
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
}

describe("apiLibs", () => {
  it("drops the generic Params so the manifest one is the only declaration", () => {
    const [api] = apiLibs(API);
    expect(api?.content).toContain("type Cell");
    expect(api?.content).not.toContain("interface Params");
  });

  it("types the exports a wallpaper may declare", () => {
    const signatures = apiLibs(API)
      .map((lib) => lib.content)
      .join("\n");
    expect(signatures).toContain("type WallpaperMain = (cell: Cell, ctx: WallpaperContext");
    expect(signatures).toContain(
      "type WallpaperFrame = (ctx: WallpaperContext, state: any, grid: Grid)",
    );
  });

  it("removes the generic Params from the real api types", () => {
    expect(realApiTypes).toContain("interface Params");
    const [api] = apiLibs(realApiTypes);
    expect(api?.content).not.toContain("interface Params");
    expect(api?.content).toContain("type WallpaperContext");
  });

  it("declares the globals the worker keeps", () => {
    const signatures = apiLibs(API)
      .map((lib) => lib.content)
      .join("\n");
    expect(signatures).toContain("declare function setTimeout");
  });

  it("gives every lib its own file path", () => {
    const paths = apiLibs(API).map((lib) => lib.filePath);
    expect(new Set(paths).size).toBe(paths.length);
  });
});

describe("paramsLib", () => {
  it("declares each param of the manifest with its type", () => {
    const lib = paramsLib(
      manifestWith({
        speed: { type: "number", label: "Speed", min: 0, max: 3, default: 1 },
        style: { type: "select", label: "Style", options: ["thin", "heavy"], default: "thin" },
      }),
    );
    expect(lib.content).toContain("readonly speed: number;");
    expect(lib.content).toContain('readonly style: "thin" | "heavy";');
  });

  it("declares an empty Params when the manifest has none", () => {
    expect(paramsLib(manifestWith({})).content).toBe("interface Params {}\n");
  });

  it("falls back to loose params without a manifest", () => {
    expect(paramsLib(null).content).toContain("[key: string]: unknown");
  });

  it("keeps the same file path so the lib can be swapped", () => {
    expect(paramsLib(null).filePath).toBe(paramsLib(manifestWith({})).filePath);
  });
});
