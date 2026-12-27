import { createGridBuffers } from "/src/grid-buffers.ts";
import { createWallpaperInstance } from "/src/runtime/wallpaper-instance.ts";
import { parseWallpaperModule } from "/src/runtime/wallpaper-module.ts";

const SPACE = 0x20;

async function loadModule(code) {
  const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
  try {
    const parsed = parseWallpaperModule(await import(/* @vite-ignore */ url));
    if (!parsed.ok) throw new Error(parsed.error);
    return { module: parsed.value, url };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function inkRatio({ chars }) {
  let ink = 0;
  for (const codePoint of chars) if (codePoint !== SPACE && codePoint !== 0) ink++;
  return ink / chars.length;
}

async function measure({ code, shape, colors, params, sprites, fps, warmup, frames }) {
  const { module, url } = await loadModule(code);
  const created = createWallpaperInstance(module, {
    shape,
    colors,
    params,
    sprites,
    moduleUrl: url,
  });
  if (!created.ok) throw new Error(`setup failed: ${created.error.message}`);
  const instance = created.value;
  const buffers = createGridBuffers(shape);
  const request = { elapsed: 1 / fps, aspect: shape.aspect, params, restart: false, buffers };
  const timings = new Float64Array(frames);
  let failures = 0;
  let firstFailure = null;
  let warnings = 0;
  for (let frame = 0; frame < warmup + frames; frame++) {
    const start = performance.now();
    const result = instance.drawFrame(request);
    const elapsed = performance.now() - start;
    if (frame >= warmup) timings[frame - warmup] = elapsed;
    warnings += result.warnings.length;
    if (result.outcome.kind !== "drawn") {
      failures++;
      firstFailure ??= result.outcome.error.message;
    }
  }
  return {
    mode: module.mode,
    timings,
    failures,
    firstFailure,
    warnings,
    ink: inkRatio(buffers),
    buffers,
  };
}

self.onmessage = async (event) => {
  try {
    const result = await measure(event.data);
    const { chars, fg, bg } = result.buffers;
    self.postMessage({ ok: true, result }, [
      result.timings.buffer,
      chars.buffer,
      fg.buffer,
      bg.buffer,
    ]);
  } catch (error) {
    self.postMessage({ ok: false, error: String(error?.stack ?? error) });
  }
};
