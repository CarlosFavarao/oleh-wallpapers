import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import playwright from "playwright";
import { createServer } from "vite";

const USAGE =
  "usage: node scripts/measure-glow.mjs [--frames 300] [--port 5521] [--size 1920x1080 --size 3840x2160] [--font 8] [--headed] [--out <folder for PNG captures>]";

const { values } = parseArgs({
  options: {
    frames: { type: "string", default: "300" },
    port: { type: "string", default: "5521" },
    size: { type: "string", multiple: true },
    font: { type: "string", default: "8" },
    headed: { type: "boolean", default: false },
    out: { type: "string" },
    help: { type: "boolean", default: false },
  },
});

if (values.help) {
  console.log(USAGE);
  process.exit(0);
}

function parseSize(text) {
  const match = /^(\d+)x(\d+)$/.exec(text);
  if (match === null) throw new Error(`size must look like 1920x1080, got ${text}`);
  return { width: Number(match[1]), height: Number(match[2]) };
}

const sizes = (values.size ?? ["1920x1080", "3840x2160"]).map(parseSize);
const frames = Number(values.frames);
const fontSize = Number(values.font);
const port = Number(values.port);

async function setupPage(page) {
  await page.evaluate(async () => {
    const [{ GlyphRenderer }, { createGridBuffers }] = await Promise.all([
      import("/src/renderer/glyph-renderer.ts"),
      import("/src/grid-buffers.ts"),
    ]);
    const title = "OLEH WALLPAPERS";
    const field = " .,:;-=+*#%@";
    function scene(layout) {
      const buffers = createGridBuffers(layout);
      const titleRow = Math.floor(layout.rows / 2);
      const titleStart = Math.floor((layout.cols - title.length) / 2);
      let seed = 7;
      const random = () => {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        return seed / 0x7fffffff;
      };
      for (let row = 0; row < layout.rows; row++) {
        for (let col = 0; col < layout.cols; col++) {
          const index = row * layout.cols + col;
          const wave = Math.sin(col * 0.11 + row * 0.07) * 0.5 + 0.5;
          const star = random() < 0.01;
          const titleIndex = col - titleStart;
          const inTitle = row === titleRow && titleIndex >= 0 && titleIndex < title.length;
          const char = inTitle
            ? title.charAt(titleIndex)
            : star
              ? "*"
              : field.charAt(Math.floor(wave * 0.6 * field.length));
          const fg = inTitle
            ? 0xfff2c0
            : star
              ? 0x9fe8ff
              : (Math.floor(wave * 40 + 20) << 8) | Math.floor(wave * 120 + 40);
          buffers.chars[index] = char.codePointAt(0) ?? 32;
          buffers.fg[index] = fg;
          buffers.bg[index] = 0x05070a;
        }
      }
      return buffers;
    }
    let canvas = document.createElement("canvas");
    let renderer = null;
    window.glowBench = {
      info() {
        const gl = canvas.getContext("webgl2");
        const debug = gl.getExtension("WEBGL_debug_renderer_info");
        return {
          renderer: debug
            ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)
            : gl.getParameter(gl.RENDERER),
          timerQuery: gl.getExtension("EXT_disjoint_timer_query_webgl2") !== null,
          colorBufferFloat: gl.getExtension("EXT_color_buffer_float") !== null,
        };
      },
      prepare({ width, height, fontSize, glow }) {
        renderer?.dispose();
        canvas.remove();
        canvas = document.createElement("canvas");
        document.body.append(canvas);
        renderer = new GlyphRenderer(canvas);
        const render = { fps: 30, fontSize, background: "#05070a", foreground: "#ffffff", glow };
        const layout = renderer.resize({ width, height, devicePixelRatio: 1, render });
        const buffers = scene(layout);
        renderer.draw(buffers);
        return { layout, buffers };
      },
      async gpuTime({ width, height, fontSize, glow, frames }) {
        const { buffers } = window.glowBench.prepare({ width, height, fontSize, glow });
        const gl = canvas.getContext("webgl2");
        const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
        if (!ext) return null;
        const queries = [];
        for (let frame = 0; frame < frames; frame++) {
          const query = gl.createQuery();
          gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
          renderer.draw(buffers);
          gl.endQuery(ext.TIME_ELAPSED_EXT);
          queries.push(query);
          if (frame % 30 === 29) await new Promise((resolve) => requestAnimationFrame(resolve));
        }
        const results = [];
        for (const query of queries) {
          while (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
            await new Promise((resolve) => setTimeout(resolve, 5));
          }
          if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) {
            results.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
          }
          gl.deleteQuery(query);
        }
        return results;
      },
      throughput({ width, height, fontSize, glow, frames }) {
        const { buffers } = window.glowBench.prepare({ width, height, fontSize, glow });
        const gl = canvas.getContext("webgl2");
        const pixel = new Uint8Array(4);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        const start = performance.now();
        for (let frame = 0; frame < frames; frame++) renderer.draw(buffers);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        return (performance.now() - start) / frames;
      },
      capture({ width, height, fontSize, glow }) {
        window.glowBench.prepare({ width, height, fontSize, glow });
        return canvas.toDataURL("image/png");
      },
    };
  });
}

function describeGpuTimes(samples) {
  if (samples === null) return "GPU timer unavailable";
  const sorted = [...samples].sort((a, b) => a - b);
  const pick = (fraction) =>
    sorted[Math.min(sorted.length - 1, Math.floor(fraction * sorted.length))];
  return `GPU median ${pick(0.5).toFixed(3)} ms, p95 ${pick(0.95).toFixed(3)} ms (${sorted.length} samples)`;
}

const server = await createServer({
  root: fileURLToPath(new URL("..", import.meta.url)),
  configFile: false,
  logLevel: "silent",
  server: { port, strictPort: true },
  optimizeDeps: { noDiscovery: true },
  plugins: [
    {
      name: "blank-page",
      configureServer(vite) {
        vite.middlewares.use((request, response, next) => {
          if (request.url !== "/") return next();
          response.setHeader("content-type", "text/html");
          response.end("<!doctype html><html><body style='margin:0'></body></html>");
        });
      },
    },
  ],
});
await server.listen();

const browser = await playwright.chromium.launch({
  channel: process.platform === "win32" ? "msedge" : "chrome",
  headless: !values.headed,
});

try {
  const page = await browser.newPage();
  await page.goto(`http://localhost:${port}/`);
  await setupPage(page);
  const info = await page.evaluate(() => window.glowBench.info());
  console.log(`GPU: ${info.renderer}`);
  console.log(`timer query: ${info.timerQuery}, EXT_color_buffer_float: ${info.colorBufferFloat}`);

  for (const size of sizes) {
    for (const glow of [0, 1]) {
      const options = { ...size, fontSize, glow, frames };
      await page.evaluate((o) => window.glowBench.throughput({ ...o, frames: 30 }), options);
      const perFrame = await page.evaluate((o) => window.glowBench.throughput(o), options);
      const gpu = await page.evaluate((o) => window.glowBench.gpuTime(o), options);
      console.log(
        `${size.width}x${size.height} font ${fontSize} glow ${glow}: frame ${perFrame.toFixed(3)} ms (draw + sync over ${frames} frames); ${describeGpuTimes(gpu)}`,
      );
    }
  }

  if (values.out) {
    await mkdir(values.out, { recursive: true });
    for (const glow of [0, 0.5, 1]) {
      for (const capture of [
        { width: 1280, height: 720, fontSize: 16 },
        { width: 1280, height: 720, fontSize: 8 },
      ]) {
        const url = await page.evaluate((o) => window.glowBench.capture(o), { ...capture, glow });
        const file = join(values.out, `glow-${glow}-font-${capture.fontSize}.png`);
        await writeFile(file, Buffer.from(url.split(",")[1], "base64"));
        console.log(`wrote ${file}`);
      }
    }
  }
} finally {
  await browser.close();
  await server.close();
}
