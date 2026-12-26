import { existsSync } from "node:fs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const DEFAULT_ROOT = fileURLToPath(new URL("../src", import.meta.url));

function describeError(error) {
  const where = [error.node, error.port].filter(Boolean).join(".");
  return `${where ? `${where}: ` : ""}${error.message} (${error.path})`;
}

async function findGraphFolders(root) {
  const folders = [];
  const pending = [root];
  while (pending.length > 0) {
    const directory = pending.pop();
    const entries = await readdir(directory, { withFileTypes: true });
    if (entries.some((entry) => entry.isFile() && entry.name === "graph.json")) {
      folders.push(directory);
    }
    for (const entry of entries) {
      if (entry.isDirectory() && entry.name !== "node_modules") {
        pending.push(join(directory, entry.name));
      }
    }
  }
  return folders.sort();
}

async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

async function readSprites(engine, folder) {
  const directory = join(folder, "sprites");
  if (!existsSync(directory)) return { names: [], errors: [] };
  const files = (await readdir(directory)).filter((file) => file.endsWith(".json")).sort();
  const names = [];
  const errors = [];
  for (const file of files) {
    const name = file.slice(0, -".json".length);
    const sprite = engine.parseSprite(name, await readJson(join(directory, file)));
    if (sprite.ok) names.push(name);
    else errors.push(...sprite.error.map((issue) => ({ node: issue.file, port: null, ...issue })));
  }
  return { names, errors };
}

async function buildFolder(engine, root, folder) {
  const label = relative(root, folder).replaceAll("\\", "/");
  const graph = engine.parseGraph(await readJson(join(folder, "graph.json")));
  if (!graph.ok) return { label, errors: graph.error };
  const manifest = engine.parseManifest(await readJson(join(folder, "manifest.json")));
  if (!manifest.ok) {
    return {
      label,
      errors: manifest.error.map((issue) => ({ node: null, port: null, ...issue })),
    };
  }
  const sprites = await readSprites(engine, folder);
  if (sprites.errors.length > 0) return { label, errors: sprites.errors };
  const compiled = engine.compileGraph(graph.value, manifest.value, sprites.names);
  if (!compiled.ok) return { label, errors: compiled.error };
  await writeFile(join(folder, "main.js"), compiled.value);
  return { label, errors: [] };
}

const root = resolve(process.argv[2] ?? DEFAULT_ROOT);
const server = await createServer({
  root: fileURLToPath(new URL("..", import.meta.url)),
  configFile: false,
  appType: "custom",
  logLevel: "silent",
  server: { middlewareMode: true },
  optimizeDeps: { noDiscovery: true },
});

let failed = false;
try {
  const engine = await server.ssrLoadModule("@oleh-wallpapers/engine");
  for (const folder of await findGraphFolders(root)) {
    const { label, errors } = await buildFolder(engine, root, folder);
    for (const error of errors) {
      failed = true;
      console.error(`${label}: ${describeError(error)}`);
    }
    if (errors.length === 0) console.log(`${label}: main.js written`);
  }
} finally {
  await server.close();
}
process.exit(failed ? 1 : 0);
