function finite(x) {
  return Number.isFinite(x) ? x : 0;
}

function hash(i, j, k) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

function drawArt(grid, ctx, rows, x, y, color) {
  const left = Math.floor(x);
  const top = Math.floor(y);
  for (let r = 0; r < rows.length; r++) {
    const row = top + r;
    if (row < 0 || row >= ctx.rows) continue;
    const line = rows[r];
    for (let c = 0; c < line.length; c++) {
      const column = left + c;
      if (line[c] === 32 || column < 0 || column >= ctx.cols) continue;
      const index = row * ctx.cols + column;
      grid.chars[index] = line[c];
      grid.fg[index] = color;
    }
  }
}

function riseParticles(grid, ctx, count, seed, glyphs, speed, left, right, top, bottom, color) {
  const x0 = left * ctx.cols;
  const x1 = right * ctx.cols;
  const y0 = top * ctx.rows;
  const y1 = bottom * ctx.rows;
  const w = x1 - x0;
  const h = y1 - y0;
  if (w <= 0 || h <= 0) return;
  for (let i = 0; i < count; i++) {
    const r1 = hash(i, seed, 0);
    const r2 = hash(i, seed, 1);
    const r3 = hash(i, seed, 2);
    const v = speed * (4 + 8 * r3);
    const t = r2 + ctx.time * v / h;
    const x = x0 + r1 * w + Math.sin(ctx.time * 2 + r3 * 2 * Math.PI);
    const y = y1 - (t - Math.floor(t)) * h;
    const column = Math.floor(x);
    const row = Math.floor(y);
    if (column >= 0 && column < ctx.cols && row >= 0 && row < ctx.rows) {
      const index = row * ctx.cols + column;
      grid.chars[index] = glyphs[Math.floor(r3 * glyphs.length)];
      grid.fg[index] = color;
    }
  }
}

const n3_glyphs = [111, 176, 46];
const n6_art = [[62, 60, 40, 40, 40, 176, 62]];
const n6_artMirrored = [[60, 176, 41, 41, 41, 62, 60]];

export function frame(ctx, state, grid) {
  const n2_value = ctx.params["speed"] === 0 ? 0 : 12 / ctx.params["speed"];
  const n4_cycle = ctx.time / n2_value + 0;
  const n4_progress = n4_cycle - Math.floor(n4_cycle);
  const n4_value = n2_value === 0 ? (-8) : (-8) + (ctx.cols - (-8)) * (1 - Math.abs(2 * n4_progress - 1));
  const n4_back = n2_value !== 0 && n4_progress >= 0.5 ? 1 : 0;
  {
    const cols = ctx.cols;
    const rows = ctx.rows;
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < cols; column++) {
        const index = row * cols + column;
        grid.chars[index] = 32;
        grid.fg[index] = 0xffffff;
        grid.bg[index] = 0x0b2a40;
      }
    }
  }
  riseParticles(grid, ctx, 30, 1, n3_glyphs, 1, 0, 1, 0, 1, 0x9fd8ff);
  drawArt(grid, ctx, finite(n4_back) >= 0.5 ? n6_artMirrored : n6_art, finite(n4_value), 4, 0xffb347);
}
