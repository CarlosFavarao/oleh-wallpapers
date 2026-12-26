import { strToU8, zipSync } from "fflate";
import { type Graph, parseGraph } from "../graph/graph";
import { type Manifest, parseManifest } from "../manifest/manifest";
import { err, ok, type Result } from "../result";
import {
  encodeSprite,
  MAX_SPRITES,
  parseSprite,
  SPRITE_NAME,
  type Sprite,
  spriteFileName,
} from "../sprite/sprite";
import {
  fileLimitMessage,
  MAX_ERRORS,
  type PackageError,
  type PackageFileName,
  packageLimitMessage,
  spriteNameOf,
  unpack,
  unpackedLimitMessage,
} from "./unpack";

export type { PackageError };

export type WallpaperPackage = {
  manifest: Manifest;
  code: string;
  graph?: Graph;
  sprites?: Sprite[];
  preview?: Uint8Array<ArrayBuffer>;
  readme?: string;
};

function decodeText(bytes: Uint8Array, file: string): Result<string, PackageError> {
  try {
    return ok(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return err({ file, message: "is not valid UTF-8" });
  }
}

export function readPackage(bytes: Uint8Array): Result<WallpaperPackage, PackageError[]> {
  const unpacked = unpack(bytes);
  if (!unpacked.ok) return unpacked;
  const files = unpacked.value;

  const errors: PackageError[] = [];
  const manifestBytes = files.get("manifest.json");
  const codeBytes = files.get("main.js");
  if (!manifestBytes) errors.push({ file: "manifest.json", message: "is missing" });
  if (!codeBytes) errors.push({ file: "main.js", message: "is missing" });
  if (!manifestBytes || !codeBytes) return err(errors);

  const manifestText = decodeText(manifestBytes, "manifest.json");
  const code = decodeText(codeBytes, "main.js");
  const graphBytes = files.get("graph.json");
  const graphText = graphBytes ? decodeText(graphBytes, "graph.json") : null;
  const readmeBytes = files.get("README.md");
  const readme = readmeBytes ? decodeText(readmeBytes, "README.md") : null;
  for (const text of [manifestText, code, graphText, readme]) {
    if (text && !text.ok) errors.push(text.error);
  }
  if (errors.length > 0 || !manifestText.ok || !code.ok) return err(errors);

  const sprites = readSprites(files);
  if (!sprites.ok) errors.push(...sprites.error);
  const manifest = readManifest(manifestText.value);
  if (!manifest.ok) errors.push(...manifest.error);
  const graph = graphText?.ok ? readGraph(graphText.value) : null;
  if (graph && !graph.ok) errors.push(...graph.error);
  if (errors.length > 0 || !manifest.ok || !sprites.ok) return err(errors);

  const pkg: WallpaperPackage = { manifest: manifest.value, code: code.value };
  if (graph?.ok) pkg.graph = graph.value;
  if (sprites.value.length > 0) pkg.sprites = sprites.value;
  const preview = files.get("preview.webp");
  if (preview) pkg.preview = preview;
  if (readme?.ok) pkg.readme = readme.value;
  return ok(pkg);
}

function parseJson(text: string, file: string): Result<unknown, PackageError[]> {
  try {
    return ok(JSON.parse(text));
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    return err([{ file, message: `is not valid JSON: ${detail}` }]);
  }
}

function readManifest(text: string): Result<Manifest, PackageError[]> {
  const json = parseJson(text, "manifest.json");
  if (!json.ok) return json;
  const manifest = parseManifest(json.value);
  if (manifest.ok) return manifest;
  return err(
    manifest.error.map((e) => ({
      file: "manifest.json",
      message: e.path ? `${e.path}: ${e.message}` : e.message,
    })),
  );
}

function readGraph(text: string): Result<Graph, PackageError[]> {
  const json = parseJson(text, "graph.json");
  if (!json.ok) return json;
  const graph = parseGraph(json.value);
  if (graph.ok) return graph;
  return err(
    graph.error.map((e) => ({
      file: "graph.json",
      message: e.path ? `${e.path}: ${e.message}` : e.message,
    })),
  );
}

function readSprites(
  files: ReadonlyMap<PackageFileName, Uint8Array>,
): Result<Sprite[], PackageError[]> {
  const errors: PackageError[] = [];
  const sprites: Sprite[] = [];
  const entries = [...files].flatMap(([entry, bytes]) => {
    const name = spriteNameOf(entry);
    return name === null ? [] : [{ entry, name, bytes }];
  });
  entries.sort((a, b) => (a.name < b.name ? -1 : 1));
  for (const { entry, name, bytes } of entries) {
    if (errors.length >= MAX_ERRORS) break;
    const text = decodeText(bytes, entry);
    if (!text.ok) {
      errors.push(text.error);
      continue;
    }
    const json = parseJson(text.value, entry);
    if (!json.ok) {
      errors.push(...json.error);
      continue;
    }
    const sprite = parseSprite(name, json.value);
    if (sprite.ok) sprites.push(sprite.value);
    else {
      errors.push(
        ...sprite.error.map((e) => ({
          file: e.file,
          message: e.path ? `${e.path}: ${e.message}` : e.message,
        })),
      );
    }
  }
  return errors.length > 0 ? err(errors.slice(0, MAX_ERRORS)) : ok(sprites);
}

function spriteEntries(
  sprites: readonly Sprite[],
): Result<[PackageFileName, Uint8Array][], PackageError[]> {
  const errors: PackageError[] = [];
  const names = new Set<string>();
  const entries: [PackageFileName, Uint8Array][] = [];
  for (const sprite of sprites) {
    const file = spriteFileName(sprite.name);
    if (!SPRITE_NAME.test(sprite.name)) {
      errors.push({ file, message: `name must match ${SPRITE_NAME.source}` });
    } else if (names.has(sprite.name)) {
      errors.push({ file, message: "appears more than once" });
    } else {
      names.add(sprite.name);
      entries.push([
        `sprites/${sprite.name}.json`,
        strToU8(JSON.stringify(encodeSprite(sprite), null, 2)),
      ]);
    }
  }
  if (sprites.length > MAX_SPRITES) {
    errors.push({ file: null, message: `has more than ${MAX_SPRITES} sprites` });
  }
  return errors.length > 0 ? err(errors) : ok(entries);
}

export function writePackage(
  pkg: WallpaperPackage,
): Result<Uint8Array<ArrayBuffer>, PackageError[]> {
  const entries: [PackageFileName, Uint8Array][] = [
    ["manifest.json", strToU8(JSON.stringify(pkg.manifest, null, 2))],
    ["main.js", strToU8(pkg.code)],
  ];
  if (pkg.graph) entries.push(["graph.json", strToU8(JSON.stringify(pkg.graph, null, 2))]);
  if (pkg.preview) entries.push(["preview.webp", pkg.preview]);
  if (pkg.readme !== undefined) entries.push(["README.md", strToU8(pkg.readme)]);
  const sprites = spriteEntries(pkg.sprites ?? []);
  if (!sprites.ok) return sprites;
  entries.push(...sprites.value);

  const errors: PackageError[] = [];
  let unpackedBytes = 0;
  let unpackedReported = false;
  for (const [name, bytes] of entries) {
    unpackedBytes += bytes.byteLength;
    const tooLarge = fileLimitMessage(name, bytes.byteLength);
    if (tooLarge) errors.push({ file: name, message: tooLarge });
    const tooLargeTotal = unpackedLimitMessage(unpackedBytes);
    if (tooLargeTotal && !unpackedReported) {
      unpackedReported = true;
      errors.push({ file: name, message: tooLargeTotal });
    }
  }
  if (errors.length > 0) return err(errors);

  const zipped = new Uint8Array(zipSync(Object.fromEntries(entries)));
  const zippedTooLarge = packageLimitMessage(zipped.byteLength);
  if (zippedTooLarge) return err([{ file: null, message: zippedTooLarge }]);
  return ok(zipped);
}
