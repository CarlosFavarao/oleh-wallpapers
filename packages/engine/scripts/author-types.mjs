import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const SOURCE_PATH = new URL("../src/runtime/wallpaper-types.ts", import.meta.url);
export const OUTPUT_PATH = new URL("../wallpaper-api.d.ts", import.meta.url);
export const REGENERATE_COMMAND = "pnpm --filter @oleh-wallpapers/engine build:author-types";

const AUTHOR_NAMES = {
  WallpaperContext: "WallpaperContext",
  CellInfo: "Cell",
  GridApi: "Grid",
  GridCell: "GridCell",
  Sprite: "Sprite",
  SpriteOptions: "SpriteOptions",
  ColorInput: "ColorInput",
  CellValue: "CellValue",
  Params: "Params",
};

const DECLARATION_START = /^(?=[^\s}\])])/m;
const EXPORTED_DECLARATION = /^export (?:type|interface) (\w+)/;

function readDeclarations(source) {
  const byName = new Map();
  for (const chunk of source.split(DECLARATION_START)) {
    const text = chunk.trim();
    if (text === "") continue;
    const match = EXPORTED_DECLARATION.exec(text);
    if (match === null) {
      throw new Error(
        `wallpaper-types.ts may only contain "export type" and "export interface" declarations, found: ${text.split("\n")[0]}`,
      );
    }
    byName.set(match[1], text);
  }
  return byName;
}

function renameTypes(text) {
  return Object.entries(AUTHOR_NAMES).reduce(
    (current, [from, to]) => current.replace(new RegExp(`\\b${from}\\b`, "g"), to),
    text,
  );
}

const biomeBin = join(
  dirname(createRequire(import.meta.url).resolve("@biomejs/biome/package.json")),
  "bin",
  "biome",
);

function formatDeclarations(text) {
  const result = spawnSync(
    process.execPath,
    [biomeBin, "format", "--stdin-file-path=wallpaper-api.d.ts"],
    { input: text, encoding: "utf8", cwd: dirname(fileURLToPath(import.meta.url)) },
  );
  if (result.status !== 0) throw new Error(`biome format failed: ${result.stderr}`);
  return result.stdout;
}

export function generateAuthorTypes(source) {
  const declarations = readDeclarations(source);
  const body = Object.keys(AUTHOR_NAMES).map((name) => {
    const text = declarations.get(name);
    if (text === undefined) throw new Error(`wallpaper-types.ts no longer declares ${name}`);
    return renameTypes(text.replace(/^export /, ""));
  });
  return formatDeclarations(`${body.join("\n\n")}\n`);
}

export async function readGeneratedAuthorTypes() {
  return generateAuthorTypes(await readFile(SOURCE_PATH, "utf8"));
}
