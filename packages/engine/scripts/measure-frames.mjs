import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { createServer } from "vite";

const USAGE =
  "usage: node scripts/measure-frames.mjs <wallpaper folder> [--main <file>] [--frames 1200] [--warmup 120] [--grid 240x67 --grid 480x135]";
const DEFAULT_GRIDS = ["240x67", "480x135"];
const FPS = 30;
const ASPECT = 0.5;
const DEFAULT_COLORS = { fg: 0xffffff, bg: 0x000000 };

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    main: { type: "string" },
    frames: { type: "string", default: "1200" },
    warmup: { type: "string", default: "120" },
    grid: { type: "string", multiple: true },
  },
});

const [folderArgument] = positionals;
if (folderArgument === undefined) {
  console.error(USAGE);
  process.exit(1);
}

function parseGrid(text) {
  const match = /^(\d+)x(\d+)$/.exec(text);
  if (match === null) throw new Error(`grid must look like 240x67, got ${text}`);
  return { cols: Number(match[1]), rows: Number(match[2]) };
}

function percentile(sorted, fraction) {
  return sorted[Math.ceil(fraction * sorted.length) - 1];
}

async function loadEngine() {
  const server = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: false,
    appType: "custom",
    logLevel: "silent",
    server: { middlewareMode: true },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const [manifest, context, drawCells, gridBuffers, colorResolver] = await Promise.all([
      server.ssrLoadModule("/src/manifest/manifest.ts"),
      server.ssrLoadModule("/src/runtime/context.ts"),
      server.ssrLoadModule("/src/runtime/draw-cells.ts"),
      server.ssrLoadModule("/src/grid-buffers.ts"),
      server.ssrLoadModule("/src/runtime/color-resolver.ts"),
    ]);
    return { ...manifest, ...context, ...drawCells, ...gridBuffers, ...colorResolver };
  } finally {
    await server.close();
  }
}

function measureGrid(engine, main, params, grid, frames, warmup) {
  const buffers = engine.createGridBuffers(grid);
  const cell = engine.createCellInfo();
  const colors = new engine.ColorResolver();
  const random = engine.createRandom();
  const timings = new Float64Array(frames);
  for (let frame = 0; frame < warmup + frames; frame++) {
    const ctx = engine.createContext(
      { time: frame / FPS, dt: 1 / FPS, frame, ...grid, aspect: ASPECT, params },
      random.next,
    );
    const start = performance.now();
    engine.drawCells(main, cell, ctx, undefined, buffers, DEFAULT_COLORS, colors);
    const elapsed = performance.now() - start;
    if (frame >= warmup) timings[frame - warmup] = elapsed;
  }
  const sorted = [...timings].sort((a, b) => a - b);
  const mean = sorted.reduce((sum, value) => sum + value, 0) / sorted.length;
  return {
    median: percentile(sorted, 0.5),
    p95: percentile(sorted, 0.95),
    p99: percentile(sorted, 0.99),
    mean,
  };
}

const folder = resolve(folderArgument);
const mainPath = resolve(values.main ?? join(folder, "main.js"));
const frames = Number(values.frames);
const warmup = Number(values.warmup);
const grids = (values.grid ?? DEFAULT_GRIDS).map(parseGrid);

const engine = await loadEngine();
const manifest = engine.parseManifest(JSON.parse(await readFile(join(folder, "manifest.json"))));
if (!manifest.ok) throw new Error(`manifest.json is invalid: ${JSON.stringify(manifest.error)}`);
const params = engine.resolveParams(manifest.value, {});
const module = await import(pathToFileURL(mainPath).href);
if (typeof module.main !== "function") throw new Error(`${mainPath} does not export main`);

console.log(mainPath);
console.log(`node ${process.version}, ${frames} frames after ${warmup} warmup, dt 1/${FPS} s`);
for (const grid of grids) {
  const stats = measureGrid(engine, module.main, params, grid, frames, warmup);
  const format = (value) => `${value.toFixed(2)} ms`.padStart(10);
  console.log(
    `${`${grid.cols}x${grid.rows}`.padEnd(9)} median${format(stats.median)}  p95${format(stats.p95)}  p99${format(stats.p99)}  mean${format(stats.mean)}`,
  );
}
