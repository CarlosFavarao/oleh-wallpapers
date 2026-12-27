import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const WALLPAPERS_ROOT = fileURLToPath(new URL("../../wallpapers/src/", import.meta.url));

async function readOptional(path) {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

async function readSpriteFiles(folder) {
  const names = await readdir(join(folder, "sprites")).catch((error) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  const files = {};
  for (const name of names.filter((file) => file.endsWith(".json")).sort()) {
    files[name.slice(0, -".json".length)] = JSON.parse(
      await readFile(join(folder, "sprites", name), "utf8"),
    );
  }
  return files;
}

async function readWallpaper(root, name) {
  const folder = join(root, name);
  const [manifest, code, graph] = await Promise.all([
    readOptional(join(folder, "manifest.json")),
    readOptional(join(folder, "main.js")),
    readOptional(join(folder, "graph.json")),
  ]);
  if (manifest === null || code === null) return null;
  return {
    name,
    source: graph === null ? "code" : "graph",
    manifest: JSON.parse(manifest),
    code,
    sprites: await readSpriteFiles(folder),
  };
}

export async function discoverWallpapers(root = WALLPAPERS_ROOT) {
  const entries = await readdir(root, { withFileTypes: true });
  const folders = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  const wallpapers = await Promise.all(folders.map((name) => readWallpaper(root, name)));
  return wallpapers.filter((wallpaper) => wallpaper !== null);
}
