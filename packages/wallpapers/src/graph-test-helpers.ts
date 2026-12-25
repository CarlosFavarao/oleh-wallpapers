import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { compileGraph, parseGraph, parseManifest } from "@oleh-wallpapers/engine";
import { assert } from "vitest";

export const SRC = import.meta.dirname;

export function graphFolders(root: string = SRC): string[] {
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => {
      const folder = join(root, entry.name);
      return [...(existsSync(join(folder, "graph.json")) ? [folder] : []), ...graphFolders(folder)];
    })
    .sort();
}

export function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"));
}

export function compileFolder(folder: string): string {
  const graph = parseGraph(readJson(join(folder, "graph.json")));
  assert(graph.ok, "graph.json must parse");
  const manifest = parseManifest(readJson(join(folder, "manifest.json")));
  assert(manifest.ok, "manifest.json must parse");
  const compiled = compileGraph(graph.value, manifest.value);
  assert(compiled.ok, "graph.json must compile");
  return compiled.value;
}
