import { strToU8, zipSync } from "fflate";
import { type Graph, parseGraph } from "../graph/graph";
import { type Manifest, parseManifest } from "../manifest/manifest";
import { err, ok, type Result } from "../result";
import {
  fileLimitMessage,
  type PackageError,
  type PackageFileName,
  packageLimitMessage,
  unpack,
  unpackedLimitMessage,
} from "./unpack";

export type { PackageError };

export type WallpaperPackage = {
  manifest: Manifest;
  code: string;
  graph?: Graph;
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

  const manifest = readManifest(manifestText.value);
  if (!manifest.ok) errors.push(...manifest.error);
  const graph = graphText?.ok ? readGraph(graphText.value) : null;
  if (graph && !graph.ok) errors.push(...graph.error);
  if (errors.length > 0 || !manifest.ok) return err(errors);

  const pkg: WallpaperPackage = { manifest: manifest.value, code: code.value };
  if (graph?.ok) pkg.graph = graph.value;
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
