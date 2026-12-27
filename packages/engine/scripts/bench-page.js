import { hexColorToNumber } from "/src/color.ts";
import { parseManifest, resolveParams } from "/src/manifest/manifest.ts";
import { measureFontMetrics } from "/src/renderer/font-metrics.ts";
import { GlyphRenderer } from "/src/renderer/glyph-renderer.ts";
import { computeGridLayout } from "/src/renderer/grid-layout.ts";
import { parseSprite } from "/src/sprite/sprite.ts";

const DEVICE_PIXEL_RATIO = 1;
const QUERY_YIELD_EVERY = 30;

const metrics = measureFontMetrics();

function nextAnimationFrame() {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}

function runWorker(job) {
  return new Promise((resolve, reject) => {
    const worker = new Worker("/scripts/bench-worker.js", { type: "module" });
    worker.onmessage = (event) => {
      worker.terminate();
      if (event.data.ok) resolve(event.data.result);
      else reject(new Error(event.data.error));
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message || "bench worker failed to start"));
    };
    worker.postMessage(job);
  });
}

function parseWallpaper(wallpaper) {
  const manifest = parseManifest(wallpaper.manifest);
  if (!manifest.ok) {
    throw new Error(`${wallpaper.name}/manifest.json: ${JSON.stringify(manifest.error)}`);
  }
  const sprites = Object.entries(wallpaper.sprites).map(([name, json]) => {
    const sprite = parseSprite(name, json);
    if (!sprite.ok) throw new Error(`${wallpaper.name}/sprites/${name}.json is invalid`);
    return sprite.value;
  });
  return { manifest: manifest.value, sprites };
}

async function timeRender(buffers, screen, render, frames) {
  const canvas = document.createElement("canvas");
  document.body.append(canvas);
  const renderer = new GlyphRenderer(canvas);
  try {
    const layout = renderer.resize({ ...screen, devicePixelRatio: DEVICE_PIXEL_RATIO, render });
    if (layout.cols !== buffers.cols || layout.rows !== buffers.rows) {
      throw new Error(`renderer grid ${layout.cols}x${layout.rows} differs from the frame grid`);
    }
    renderer.draw(buffers);
    const gl = canvas.getContext("webgl2");
    const timer = gl.getExtension("EXT_disjoint_timer_query_webgl2");
    const cpu = [];
    const queries = [];
    for (let frame = 0; frame < frames; frame++) {
      const query = timer && gl.createQuery();
      if (timer) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
      const start = performance.now();
      renderer.draw(buffers);
      cpu.push(performance.now() - start);
      if (timer) {
        gl.endQuery(timer.TIME_ELAPSED_EXT);
        queries.push(query);
      }
      if (frame % QUERY_YIELD_EVERY === QUERY_YIELD_EVERY - 1) await nextAnimationFrame();
    }
    if (!timer) return { cpu, gpu: null, disjoint: 0 };
    const gpu = [];
    let disjoint = 0;
    for (const query of queries) {
      while (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) await nextAnimationFrame();
      if (gl.getParameter(timer.GPU_DISJOINT_EXT)) disjoint++;
      else gpu.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(query);
    }
    return { cpu, gpu, disjoint };
  } finally {
    renderer.dispose();
    canvas.remove();
  }
}

async function measureScreen(parsed, wallpaper, screen, options) {
  const { manifest, sprites } = parsed;
  const layout = computeGridLayout({
    ...screen,
    devicePixelRatio: DEVICE_PIXEL_RATIO,
    render: manifest.render,
    metrics,
  });
  const shape = { cols: layout.cols, rows: layout.rows, aspect: layout.aspect };
  const frame = await runWorker({
    code: wallpaper.code,
    shape,
    colors: {
      fg: hexColorToNumber(manifest.render.foreground),
      bg: hexColorToNumber(manifest.render.background),
    },
    params: resolveParams(manifest, {}),
    sprites,
    fps: manifest.render.fps,
    warmup: options.warmup,
    frames: options.frames,
  });
  const glow = manifest.render.glow ?? 0;
  const { buffers } = frame;
  const plain = await timeRender(
    buffers,
    screen,
    { ...manifest.render, glow: 0 },
    options.renderFrames,
  );
  const glowing =
    glow === 0 ? null : await timeRender(buffers, screen, manifest.render, options.renderFrames);
  return {
    screen: screen.name,
    width: screen.width,
    height: screen.height,
    grid: { cols: layout.cols, rows: layout.rows },
    fontSize: layout.fontSize,
    glow,
    mode: frame.mode,
    frame: Array.from(frame.timings),
    failures: frame.failures,
    firstFailure: frame.firstFailure,
    warnings: frame.warnings,
    ink: frame.ink,
    draw: glowing?.cpu ?? plain.cpu,
    gpu: plain.gpu,
    gpuGlow: glowing?.gpu ?? null,
    disjoint: plain.disjoint + (glowing?.disjoint ?? 0),
  };
}

function environment() {
  const gl = document.createElement("canvas").getContext("webgl2");
  const debug = gl.getExtension("WEBGL_debug_renderer_info");
  return {
    userAgent: navigator.userAgent,
    gpu: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    timerQuery: gl.getExtension("EXT_disjoint_timer_query_webgl2") !== null,
    crossOriginIsolated,
    fontMetrics: metrics,
  };
}

async function measureWallpaper(wallpaper, screens, options) {
  const parsed = parseWallpaper(wallpaper);
  const results = [];
  for (const screen of screens)
    results.push(await measureScreen(parsed, wallpaper, screen, options));
  return results;
}

window.bench = { environment, measureWallpaper };
