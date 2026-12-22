import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, assert, beforeAll, describe, expect, it } from "vitest";
import {
  generateAuthorTypes,
  OUTPUT_PATH,
  REGENERATE_COMMAND,
  SOURCE_PATH,
} from "../scripts/author-types.mjs";
import { parseManifest } from "./manifest/manifest";
import { paramsDeclaration } from "./manifest/params-declaration";

const tscBin = join(
  dirname(createRequire(import.meta.url).resolve("typescript/package.json")),
  "bin",
  "tsc",
);
const examplesDir = fileURLToPath(new URL("../../wallpapers/src", import.meta.url));

const CELL_ANNOTATIONS = `/**
 * @param {Cell} cell
 * @param {WallpaperContext} ctx
 * @returns {CellValue}
 */
`;
const FRAME_ANNOTATIONS = `/**
 * @param {WallpaperContext} ctx
 * @param {any} state
 * @param {Grid} grid
 */
`;
const SETUP_ANNOTATIONS = `/**
 * @param {WallpaperContext} ctx
 */
`;

let workDir: string;

function annotate(source: string): string {
  return source
    .replace("export function main(", `${CELL_ANNOTATIONS}export function main(`)
    .replace("export function frame(", `${FRAME_ANNOTATIONS}export function frame(`)
    .replace("export function setup(", `${SETUP_ANNOTATIONS}export function setup(`);
}

type CheckOptions = { paramsTypes?: string; apiTypes?: string };

async function checkWallpaper(name: string, source: string, options: CheckOptions = {}) {
  const dir = join(workDir, name);
  await mkdir(dir, { recursive: true });
  await writeFile(
    join(dir, "wallpaper-api.d.ts"),
    `${options.apiTypes ?? (await readFile(OUTPUT_PATH, "utf8"))}\n${options.paramsTypes ?? ""}`,
  );
  await writeFile(join(dir, "main.js"), source);
  const result = spawnSync(
    process.execPath,
    [
      tscBin,
      "--ignoreConfig",
      "--noEmit",
      "--allowJs",
      "--checkJs",
      "--strict",
      "--target",
      "ES2023",
      "--lib",
      "ES2023",
      join(dir, "main.js"),
      join(dir, "wallpaper-api.d.ts"),
    ],
    { encoding: "utf8", cwd: dir },
  );
  return { ok: result.status === 0, output: `${result.stdout}${result.stderr}` };
}

beforeAll(async () => {
  workDir = await mkdtemp(join(tmpdir(), "oleh-author-types-"));
});

afterAll(async () => {
  await rm(workDir, { recursive: true, force: true });
});

describe("author types", () => {
  it("matches the committed wallpaper-api.d.ts", async () => {
    const generated = generateAuthorTypes(await readFile(SOURCE_PATH, "utf8"));
    const committed = await readFile(OUTPUT_PATH, "utf8");
    expect(committed, `wallpaper-api.d.ts is stale. Run: ${REGENERATE_COMMAND}`).toBe(generated);
  });

  it.each(["plasma", "rain"])("type-checks the %s example", async (name) => {
    const source = annotate(await readFile(join(examplesDir, name, "main.js"), "utf8"));
    const manifest = parseManifest(
      JSON.parse(await readFile(join(examplesDir, name, "manifest.json"), "utf8")),
    );
    assert(manifest.ok, "example manifest must be valid");
    const { ok, output } = await checkWallpaper(name, source, {
      paramsTypes: paramsDeclaration(manifest.value),
    });
    expect(output).toBe("");
    expect(ok).toBe(true);
  });

  it("rejects an unknown ctx property", async () => {
    const { ok, output } = await checkWallpaper(
      "bad-ctx",
      `${CELL_ANNOTATIONS}export function main(cell, ctx) {\n  return String(ctx.tiem);\n}\n`,
    );
    expect(ok).toBe(false);
    expect(output).toContain("tiem");
  });

  it("rejects an unknown grid method", async () => {
    const { ok, output } = await checkWallpaper(
      "bad-grid",
      `${FRAME_ANNOTATIONS}export function frame(ctx, state, grid) {\n  grid.sett(0, 0, "x");\n}\n`,
    );
    expect(ok).toBe(false);
    expect(output).toContain("sett");
  });

  it("rejects an unknown ctx.params key", async () => {
    const { ok, output } = await checkWallpaper(
      "bad-param",
      `${CELL_ANNOTATIONS}export function main(cell, ctx) {\n  return String(ctx.params.missingKey * 2);\n}\n`,
    );
    expect(ok).toBe(false);
    expect(output).toContain("TS18046");
  });

  it("fails the check when a referenced type is not part of the generated file", async () => {
    const source = (await readFile(SOURCE_PATH, "utf8"))
      .replace("readonly input: Readonly<Record<string, never>>;", "readonly input: InputState;")
      .concat("\nexport type InputState = { readonly pressed: boolean };\n");
    const { ok, output } = await checkWallpaper(
      "unlisted-type",
      `${CELL_ANNOTATIONS}export function main(cell, ctx) {\n  return String(ctx.time);\n}\n`,
      { apiTypes: generateAuthorTypes(source) },
    );
    expect(ok).toBe(false);
    expect(output).toContain("TS2304");
  });

  it("compiles hostile select options as plain literals without extra declarations", async () => {
    const options = ["line\nbreak", "\u2028separator", "", "*/ } interface Evil {} /*"];
    const manifest = parseManifest({
      apiVersion: 1,
      id: "hostile",
      name: "Hostile",
      version: "1.0.0",
      author: "Me",
      params: { mode: { type: "select", label: "Mode", options, default: "" } },
    });
    assert(manifest.ok, "manifest must be valid");
    const paramsTypes = paramsDeclaration(manifest.value);
    const body = `${CELL_ANNOTATIONS}export function main(cell, ctx) {\n  return ctx.params.mode;\n}\n`;

    const accepted = await checkWallpaper("hostile-ok", body, { paramsTypes });
    expect(accepted.output).toBe("");

    const probe = await checkWallpaper("hostile-probe", body, {
      paramsTypes: `${paramsTypes}\ntype Probe = Evil;\n`,
    });
    expect(probe.output).toContain("TS2304");
  });

  describe("generator input validation", () => {
    const valid = "export type ColorInput = number | string;\n";

    it.each([
      ["an import", `import type { X } from "./x";\n${valid}`],
      ["a comment", `// note\n${valid}`],
      ["a non-exported type", `type Hidden = number;\n${valid}`],
      ["an exported const", `export const LIMIT = 1;\n${valid}`],
      ["an exported function", `${valid}\nexport function build() {}\n`],
    ])("rejects %s", (_label, source) => {
      expect(() => generateAuthorTypes(source)).toThrow(/may only contain/);
    });

    it("rejects a source that lost a listed declaration", () => {
      expect(() => generateAuthorTypes(valid)).toThrow(/no longer declares/);
    });
  });
});
