import { mkdir, writeFile } from "node:fs/promises";
import { cpus, release, totalmem } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import playwright from "playwright";
import { createServer } from "vite";
import {
  BUDGET_MS,
  BUDGET_SCREEN,
  budgetVerdict,
  combineRounds,
  formatTable,
  summarize,
} from "./bench-report.mjs";
import { discoverWallpapers } from "./bench-wallpapers.mjs";

const USAGE =
  "usage: pnpm bench [wallpaper ...] [--frames 600] [--warmup 120] [--rounds 3] [--render-frames 120] [--json <file>] [--port 5184] [--headed]";

const SCREENS = [
  { name: "1080p", width: 1920, height: 1080 },
  { name: "4K", width: 3840, height: 2160 },
];

const NOISY_SPREAD = 0.2;
const NOISY_RANGE_MS = 0.5;

const ISOLATION_HEADERS = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    frames: { type: "string", default: "600" },
    warmup: { type: "string", default: "120" },
    rounds: { type: "string", default: "3" },
    "render-frames": { type: "string", default: "120" },
    json: { type: "string" },
    port: { type: "string", default: "5184" },
    headed: { type: "boolean", default: false },
    help: { type: "boolean", default: false },
  },
});

if (values.help) {
  console.log(USAGE);
  process.exit(0);
}

function positiveInteger(name, text) {
  const value = Number(text);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`--${name} must be a positive integer, got ${text}`);
  }
  return value;
}

const options = {
  frames: positiveInteger("frames", values.frames),
  warmup: positiveInteger("warmup", values.warmup),
  rounds: positiveInteger("rounds", values.rounds),
  renderFrames: positiveInteger("render-frames", values["render-frames"]),
};

async function selectWallpapers() {
  const all = await discoverWallpapers();
  if (positionals.length === 0) return all;
  const unknown = positionals.filter((name) => !all.some((wallpaper) => wallpaper.name === name));
  if (unknown.length > 0) {
    throw new Error(
      `unknown wallpaper ${unknown.join(", ")}; found ${all.map((w) => w.name).join(", ")}`,
    );
  }
  return all.filter((wallpaper) => positionals.includes(wallpaper.name));
}

function blankPage() {
  return {
    name: "bench-page",
    configureServer(vite) {
      vite.middlewares.use((request, response, next) => {
        if (request.url !== "/") return next();
        for (const [name, value] of Object.entries(ISOLATION_HEADERS)) {
          response.setHeader(name, value);
        }
        response.setHeader("content-type", "text/html");
        response.end(
          '<!doctype html><html><body style="margin:0"><script type="module" src="/scripts/bench-page.js"></script></body></html>',
        );
      });
    },
  };
}

async function startServer() {
  const server = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: false,
    logLevel: "silent",
    server: { port: Number(values.port), strictPort: false, headers: ISOLATION_HEADERS },
    optimizeDeps: { include: ["zod"] },
    plugins: [blankPage()],
  });
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (url === undefined) throw new Error("vite did not report a local url");
  return { server, url };
}

function failOnBrokenRun(wallpaper, result) {
  if (result.failures > 0) {
    throw new Error(
      `${wallpaper.name} ${result.screen}: ${result.failures} frames failed, first: ${result.firstFailure}`,
    );
  }
}

async function measureRounds(page, wallpapers) {
  const runs = new Map();
  for (let round = 1; round <= options.rounds; round++) {
    for (const wallpaper of wallpapers) {
      process.stdout.write(`round ${round}/${options.rounds}: ${wallpaper.name}\n`);
      const results = await page.evaluate(
        ({ wallpaper, screens, options }) =>
          window.bench.measureWallpaper(wallpaper, screens, options),
        { wallpaper, screens: SCREENS, options },
      );
      for (const result of results) {
        failOnBrokenRun(wallpaper, result);
        const key = `${wallpaper.name} ${result.screen}`;
        if (!runs.has(key)) runs.set(key, { wallpaper, results: [] });
        runs.get(key).results.push(result);
      }
    }
  }
  return [...runs.values()];
}

function combineRun({ wallpaper, results }) {
  const [first] = results;
  const roundsOf = (field) => combineRounds(results.map((result) => summarize(result[field])));
  const frame = roundsOf("frame");
  return {
    wallpaper: wallpaper.name,
    source: wallpaper.source,
    mode: first.mode,
    screen: first.screen,
    width: first.width,
    height: first.height,
    grid: first.grid,
    fontSize: first.fontSize,
    glow: first.glow,
    frame,
    draw: roundsOf("draw"),
    gpu: roundsOf("gpu"),
    gpuGlow: first.glow === 0 ? null : roundsOf("gpuGlow"),
    budget: budgetVerdict(first.screen, frame),
    ink: first.ink,
    warnings: results.reduce((sum, result) => sum + result.warnings, 0),
    disjointGpuQueries: results.reduce((sum, result) => sum + result.disjoint, 0),
  };
}

function describeMachine(environment, browserVersion) {
  const [cpu] = cpus();
  return {
    os: `${process.platform} ${release()}`,
    cpu: cpu?.model.trim() ?? "unknown",
    logicalCores: cpus().length,
    memoryGb: Math.round(totalmem() / 2 ** 30),
    node: process.version,
    browser: browserVersion,
    ...environment,
  };
}

function printNotes(rows) {
  for (const row of rows) {
    if (row.warnings > 0) {
      console.log(`note: ${row.wallpaper} ${row.screen} raised ${row.warnings} color warnings`);
    }
    if (row.ink === 0) console.log(`note: ${row.wallpaper} ${row.screen} drew an empty grid`);
    const range = row.frame.p95Max - row.frame.p95Min;
    if (row.frame.p95Spread > NOISY_SPREAD && range > NOISY_RANGE_MS) {
      console.log(
        `note: ${row.wallpaper} ${row.screen} frame p95 varied ${Math.round(row.frame.p95Spread * 100)}% between rounds, check what else is using the CPU`,
      );
    }
    if (row.disjointGpuQueries > 0) {
      console.log(
        `note: ${row.wallpaper} ${row.screen} dropped ${row.disjointGpuQueries} disjoint GPU samples`,
      );
    }
  }
}

const wallpapers = await selectWallpapers();
const { server, url } = await startServer();
const browser = await playwright.chromium.launch({
  channel: process.platform === "win32" ? "msedge" : "chrome",
  headless: !values.headed,
});

try {
  const page = await browser.newPage();
  page.on("pageerror", (error) => console.error(`page error: ${error.message}`));
  await page.goto(url);
  await page.waitForFunction(() => window.bench !== undefined);
  const environment = await page.evaluate(() => window.bench.environment());
  if (!environment.crossOriginIsolated) {
    console.log("note: page is not cross-origin isolated, timers are coarse (100 us)");
  }
  const machine = describeMachine(environment, browser.version());
  console.log(`${machine.cpu}, ${machine.logicalCores} threads, ${machine.os}`);
  console.log(`${machine.browser}, GPU ${machine.gpu}`);
  console.log(
    `${wallpapers.length} wallpapers, ${options.rounds} rounds of ${options.frames} frames after ${options.warmup} warmup, render ${options.renderFrames} frames, device pixel ratio 1`,
  );

  const runs = await measureRounds(page, wallpapers);
  const rows = runs.map(combineRun);
  console.log("");
  console.log(formatTable(rows));
  console.log("");
  console.log(
    `frame: wallpaper code in the runtime (worker), budget p95 < ${BUDGET_MS} ms at ${BUDGET_SCREEN}; p95 rounds: min-max of each round's p95, spread = range / median`,
  );
  console.log(
    `draw: GlyphRenderer.draw on the main thread with the shipped glow; gpu: GPU timer query, glow off and with the shipped glow`,
  );
  printNotes(rows);

  if (values.json !== undefined) {
    const path = resolve(process.env.INIT_CWD ?? process.cwd(), values.json);
    await mkdir(dirname(path), { recursive: true });
    const report = { generatedAt: new Date().toISOString(), machine, options, rows };
    await writeFile(path, `${JSON.stringify(report, null, 2)}\n`);
    console.log(`wrote ${path}`);
  }
} finally {
  await browser.close();
  await server.close();
}
