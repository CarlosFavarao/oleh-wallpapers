import { existsSync } from "node:fs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";

const PACKAGE_ROOT = fileURLToPath(new URL("..", import.meta.url));
const SOURCE = join(PACKAGE_ROOT, "src");
const FINGERPRINTS = join(SOURCE, "previews.json");
const FINGERPRINT_MODULE = fileURLToPath(
  new URL("../../ui/src/library-store/content-fingerprint.ts", import.meta.url),
);
const PAGE_PATH = "scripts/thumbnails/index.html";
const REGENERATE_ALL = process.argv.includes("--all");

async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

async function findWallpaperFolders() {
  const entries = await readdir(SOURCE, { withFileTypes: true });
  return entries
    .filter(
      (entry) =>
        entry.isDirectory() &&
        existsSync(join(SOURCE, entry.name, "manifest.json")) &&
        existsSync(join(SOURCE, entry.name, "main.js")),
    )
    .map((entry) => entry.name)
    .sort();
}

async function readSpriteFiles(engine, name) {
  const directory = join(SOURCE, name, "sprites");
  if (!existsSync(directory)) return [];
  const files = (await readdir(directory)).filter((file) => file.endsWith(".json")).sort();
  const sprites = [];
  for (const file of files) {
    const spriteName = file.slice(0, -".json".length);
    const json = await readJson(join(directory, file));
    const parsed = engine.parseSprite(spriteName, json);
    if (!parsed.ok) throw new Error(`${name}: invalid sprite ${spriteName}`);
    sprites.push({ name: spriteName, file: json, sprite: parsed.value });
  }
  return sprites;
}

async function readWallpaper(engine, name) {
  const manifest = engine.parseManifest(await readJson(join(SOURCE, name, "manifest.json")));
  if (!manifest.ok) throw new Error(`${name}: invalid manifest`);
  const graphPath = join(SOURCE, name, "graph.json");
  const graph = existsSync(graphPath) ? engine.parseGraph(await readJson(graphPath)) : null;
  if (graph && !graph.ok) throw new Error(`${name}: invalid graph`);
  const spriteFiles = await readSpriteFiles(engine, name);
  const code = await readFile(join(SOURCE, name, "main.js"), "utf8");
  return {
    name,
    manifest: manifest.value,
    code,
    spriteFiles,
    pkg: {
      manifest: manifest.value,
      code,
      ...(graph && { graph: graph.value }),
      ...(spriteFiles.length > 0 && { sprites: spriteFiles.map(({ sprite }) => sprite) }),
    },
  };
}

async function readRecorded() {
  return existsSync(FINGERPRINTS) ? await readJson(FINGERPRINTS) : {};
}

const server = await createServer({
  root: PACKAGE_ROOT,
  configFile: false,
  logLevel: "silent",
  server: { host: "127.0.0.1", port: 0 },
  optimizeDeps: { include: ["@oleh-wallpapers/engine > zod", "@oleh-wallpapers/engine > fflate"] },
});

let browser;
let failed = false;
try {
  const engine = await server.ssrLoadModule("@oleh-wallpapers/engine");
  const { contentFingerprint } = await server.ssrLoadModule(FINGERPRINT_MODULE);
  const recorded = await readRecorded();
  const wallpapers = [];
  for (const name of await findWallpaperFolders()) {
    const wallpaper = await readWallpaper(engine, name);
    wallpapers.push({ ...wallpaper, fingerprint: contentFingerprint(wallpaper.pkg) });
  }

  const stale = wallpapers.filter(
    ({ name, fingerprint }) =>
      REGENERATE_ALL ||
      recorded[name] !== fingerprint ||
      !existsSync(join(SOURCE, name, "preview.webp")),
  );
  for (const { name } of wallpapers) {
    if (!stale.some((item) => item.name === name))
      console.log(`${name}: preview.webp is up to date`);
  }

  if (stale.length > 0) {
    await server.listen();
    const [origin] = server.resolvedUrls?.local ?? [];
    if (!origin) throw new Error("The Vite server has no local URL");
    browser = await chromium.launch({
      channel: process.platform === "win32" ? "msedge" : "chrome",
      headless: true,
    });
    const page = await browser.newPage();
    await page.goto(`${origin}${PAGE_PATH}`);
    await page.waitForFunction(() => window.renderThumbnailsReady === true);
    const results = await page.evaluate(
      (packages) => window.renderThumbnails(packages),
      stale.map(({ name, manifest, code, spriteFiles }) => ({
        name,
        manifest,
        code,
        spriteFiles: spriteFiles.map(({ name: spriteName, file }) => ({ name: spriteName, file })),
      })),
    );
    for (const result of results) {
      if ("error" in result) {
        failed = true;
        console.error(`${result.name}: ${result.error}`);
        continue;
      }
      await writeFile(
        join(SOURCE, result.name, "preview.webp"),
        Buffer.from(result.base64, "base64"),
      );
      const wallpaper = wallpapers.find(({ name }) => name === result.name);
      recorded[result.name] = wallpaper.fingerprint;
      console.log(`${result.name}: preview.webp written`);
    }
    const sorted = Object.fromEntries(
      Object.entries(recorded).sort(([a], [b]) => a.localeCompare(b)),
    );
    await writeFile(FINGERPRINTS, `${JSON.stringify(sorted, null, 2)}\n`);
  }
} finally {
  await browser?.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
