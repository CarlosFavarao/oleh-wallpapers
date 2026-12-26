import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { assert, describe, expect, it } from "vitest";
import { type Manifest, parseManifest, resolveParams } from "../manifest/manifest";
import { createContext, createRandom } from "../runtime/context";
import { createCellInfo } from "../runtime/draw-cells";
import type { WallpaperContext } from "../runtime/wallpaper-types";
import { compileGraph } from "./compile-graph";
import type { MainFunction } from "./compile-test-helpers";
import { renderHelpers } from "./generated-helpers";
import { parseGraph } from "./graph";
import { spriteTables } from "./sprite-art";

const LEGACY_GLYPH_AT = `function glyphAt(rows, column, row) {
  const line = rows[row];
  if (line === undefined) return " ";
  const glyph = line[column];
  return glyph === undefined ? " " : glyph;
}`;

const [CURRENT_GLYPH_AT = ""] = renderHelpers(new Set(["glyphAt"]));

type GlyphAt = (rows: readonly (readonly string[])[], column: number, row: number) => string;

function evaluate<T>(code: string, name: string): T {
  return new Function(`"use strict";\n${code}\nreturn ${name};`)() as T;
}

function loadMain(moduleCode: string): MainFunction {
  const code = moduleCode.replace("export function main(", "function main(");
  assert(code !== moduleCode, "the module must export main");
  return evaluate<MainFunction>(code, "main");
}

const FIXTURES = fileURLToPath(new URL("./fixtures/", import.meta.url));

function readJson(name: string): unknown {
  return JSON.parse(readFileSync(`${FIXTURES}${name}`, "utf8"));
}

function compileAquarium(): { code: string; manifest: Manifest } {
  const graph = parseGraph(readJson("legacy-aquarium.graph.json"));
  assert(graph.ok, "the aquarium graph must parse");
  const manifest = parseManifest(readJson("legacy-aquarium.manifest.json"));
  assert(manifest.ok, "the aquarium manifest must parse");
  const compiled = compileGraph(graph.value, manifest.value);
  assert(compiled.ok, "the aquarium graph must compile");
  return { code: compiled.value, manifest: manifest.value };
}

const AWKWARD_INDEXES = [
  0,
  -0,
  0.5,
  -0.5,
  1.999,
  -1,
  -2,
  -1e300,
  1e300,
  2 ** 31,
  -(2 ** 31),
  2 ** 32 - 1,
  2 ** 32,
  2 ** 53,
  Number.NaN,
  Number.POSITIVE_INFINITY,
  Number.NEGATIVE_INFINITY,
  ...Array.from({ length: 14 }, (_, index) => index - 3),
];

const ARTS = ["", "x", "<°)))><", " /\\\n(  )\n \\/", "ab\n\nlonger line\n c", "日本\n🐟 ~"];

type Mismatch = { frame: number; x: number; y: number; legacy: string; current: string };

function firstMismatch(
  legacy: MainFunction,
  current: MainFunction,
  contexts: readonly WallpaperContext[],
): { mismatch: Mismatch | null; glyphs: Set<string> } {
  const glyphs = new Set<string>();
  const cell = createCellInfo();
  for (const [frame, ctx] of contexts.entries()) {
    for (let y = 0; y < ctx.rows; y++) {
      for (let x = 0; x < ctx.cols; x++) {
        cell.x = x;
        cell.y = y;
        cell.u = ctx.cols === 1 ? 0 : x / (ctx.cols - 1);
        cell.v = ctx.rows === 1 ? 0 : y / (ctx.rows - 1);
        cell.index = y * ctx.cols + x;
        const legacyCell = JSON.stringify(legacy(cell, ctx));
        const currentCell = JSON.stringify(current(cell, ctx));
        if (legacyCell !== currentCell) {
          return { mismatch: { frame, x, y, legacy: legacyCell, current: currentCell }, glyphs };
        }
        glyphs.add(JSON.parse(currentCell).char);
      }
    }
  }
  return { mismatch: null, glyphs };
}

describe("sprite lookups", () => {
  it("return the same glyph as the legacy lookup for any column and row", () => {
    const legacy = evaluate<GlyphAt>(LEGACY_GLYPH_AT, "glyphAt");
    const current = evaluate<GlyphAt>(CURRENT_GLYPH_AT, "glyphAt");
    for (const art of ARTS) {
      const { rows, mirrored } = spriteTables(art);
      for (const table of [rows, mirrored]) {
        for (const row of AWKWARD_INDEXES) {
          for (const column of AWKWARD_INDEXES) {
            expect(current(table, column, row), `${JSON.stringify(art)} at ${column}, ${row}`).toBe(
              legacy(table, column, row),
            );
          }
        }
      }
    }
  });

  it("draw the aquarium exactly like the legacy lookup, cell by cell", () => {
    const { code, manifest } = compileAquarium();
    const legacyCode = code.replace(CURRENT_GLYPH_AT, LEGACY_GLYPH_AT);
    assert(legacyCode !== code, "the aquarium must use the sprite lookup");
    const legacy = loadMain(legacyCode);
    const current = loadMain(code);
    const random = createRandom();
    const settings = [
      { grid: { cols: 240, rows: 67 }, params: {} },
      { grid: { cols: 37, rows: 11 }, params: { speed: 2.7, sway: 4 } },
    ];
    const contexts = settings.flatMap(({ grid, params }) =>
      Array.from({ length: 24 }, (_, frame) =>
        createContext(
          {
            time: frame * 8.3 + 0.37,
            dt: 1 / 30,
            frame,
            ...grid,
            aspect: 0.5,
            params: resolveParams(manifest, params),
          },
          random.next,
        ),
      ),
    );

    const { mismatch, glyphs } = firstMismatch(legacy, current, contexts);

    expect(mismatch).toBeNull();
    expect([...glyphs].filter((glyph) => !" .·~≈".includes(glyph)).length).toBeGreaterThan(5);
  }, 20_000);
});
