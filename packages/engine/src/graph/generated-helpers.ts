export type HelperName =
  | "finite"
  | "power"
  | "smoothstep"
  | "remap"
  | "distance"
  | "hash"
  | "lerp"
  | "noise"
  | "mixColor"
  | "gradient"
  | "glyphAt"
  | "drawArt"
  | "fallParticles"
  | "riseParticles"
  | "driftParticles"
  | "twinkleParticles";

type Helper = { readonly requires: readonly HelperName[]; readonly source: string };

function particleHelper(name: string, position: string): Helper {
  return {
    requires: ["hash"],
    source: `function ${name}(grid, ctx, count, seed, glyphs, speed, left, right, top, bottom, color) {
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
    ${position}
    const column = Math.floor(x);
    const row = Math.floor(y);
    if (column >= 0 && column < ctx.cols && row >= 0 && row < ctx.rows) {
      const index = row * ctx.cols + column;
      grid.chars[index] = glyphs[Math.floor(r3 * glyphs.length)];
      grid.fg[index] = color;
    }
  }
}`,
  };
}

const HELPERS: { readonly [N in HelperName]: Helper } = {
  finite: {
    requires: [],
    source: `function finite(x) {
  return Number.isFinite(x) ? x : 0;
}`,
  },
  power: {
    requires: [],
    source: `function power(a, b) {
  const result = a ** b;
  return Number.isFinite(result) ? result : 0;
}`,
  },
  smoothstep: {
    requires: [],
    source: `function smoothstep(edge0, edge1, x) {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = Math.min(Math.max((x - edge0) / (edge1 - edge0), 0), 1);
  return t * t * (3 - 2 * t);
}`,
  },
  remap: {
    requires: [],
    source: `function remap(x, inMin, inMax, outMin, outMax) {
  if (inMin === inMax) return outMin;
  return outMin + ((x - inMin) * (outMax - outMin)) / (inMax - inMin);
}`,
  },
  distance: {
    requires: [],
    source: `function distance(x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  return Math.sqrt(dx * dx + dy * dy);
}`,
  },
  hash: {
    requires: [],
    source: `function hash(i, j, k) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}`,
  },
  lerp: {
    requires: [],
    source: `function lerp(a, b, t) {
  return a + (b - a) * t;
}`,
  },
  noise: {
    requires: ["hash", "lerp"],
    source: `function noise(x, y, z) {
  const fx0 = Math.floor(x);
  const fy0 = Math.floor(y);
  const fz0 = Math.floor(z);
  const i = fx0 | 0;
  const j = fy0 | 0;
  const k = fz0 | 0;
  const fx = x - fx0;
  const fy = y - fy0;
  const fz = z - fz0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const sz = fz * fz * (3 - 2 * fz);
  const i1 = i + 1;
  const j1 = j + 1;
  const k1 = k + 1;
  return lerp(
    lerp(lerp(hash(i, j, k), hash(i1, j, k), sx), lerp(hash(i, j1, k), hash(i1, j1, k), sx), sy),
    lerp(lerp(hash(i, j, k1), hash(i1, j, k1), sx), lerp(hash(i, j1, k1), hash(i1, j1, k1), sx), sy),
    sz,
  );
}`,
  },
  mixColor: {
    requires: [],
    source: `function mixColor(a, b, t) {
  const amount = Math.min(Math.max(t, 0), 1);
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const r = Math.round(ar + (((b >> 16) & 255) - ar) * amount);
  const g = Math.round(ag + (((b >> 8) & 255) - ag) * amount);
  const bl = Math.round(ab + ((b & 255) - ab) * amount);
  return (r << 16) | (g << 8) | bl;
}`,
  },
  gradient: {
    requires: ["mixColor"],
    source: `function gradient(t, positions, colors) {
  const last = positions.length - 1;
  if (t <= positions[0]) return colors[0];
  if (t >= positions[last]) return colors[last];
  for (let i = 1; i <= last; i++) {
    if (t < positions[i]) {
      const from = positions[i - 1];
      return mixColor(colors[i - 1], colors[i], (t - from) / (positions[i] - from));
    }
  }
  return colors[last];
}`,
  },
  glyphAt: {
    requires: [],
    source: `function glyphAt(rows, column, row) {
  if (row !== (row | 0) || row < 0 || row >= rows.length) return " ";
  const line = rows[row];
  if (column !== (column | 0) || column < 0 || column >= line.length) return " ";
  return line[column];
}`,
  },
  drawArt: {
    requires: [],
    source: `function drawArt(grid, ctx, rows, x, y, color) {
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
}`,
  },
  fallParticles: particleHelper(
    "fallParticles",
    `const v = speed * (4 + 8 * r3);
    const t = r2 + ctx.time * v / h;
    const x = x0 + r1 * w;
    const y = y0 + (t - Math.floor(t)) * h;`,
  ),
  riseParticles: particleHelper(
    "riseParticles",
    `const v = speed * (4 + 8 * r3);
    const t = r2 + ctx.time * v / h;
    const x = x0 + r1 * w + Math.sin(ctx.time * 2 + r3 * 2 * Math.PI);
    const y = y1 - (t - Math.floor(t)) * h;`,
  ),
  driftParticles: particleHelper(
    "driftParticles",
    `const v = speed * (4 + 8 * r3);
    const t = r1 + ctx.time * v / w;
    const x = x0 + (t - Math.floor(t)) * w;
    const y = y0 + r2 * h + Math.sin(ctx.time + r3 * 2 * Math.PI);`,
  ),
  twinkleParticles: particleHelper(
    "twinkleParticles",
    `if (!(Math.sin(ctx.time * speed * (1 + r3) * 3 + r1 * 2 * Math.PI) > 0)) continue;
    const x = x0 + r1 * w;
    const y = y0 + r2 * h;`,
  ),
};

const HELPER_ORDER: readonly HelperName[] = [
  "finite",
  "power",
  "smoothstep",
  "remap",
  "distance",
  "hash",
  "lerp",
  "noise",
  "mixColor",
  "gradient",
  "glyphAt",
  "drawArt",
  "fallParticles",
  "riseParticles",
  "driftParticles",
  "twinkleParticles",
];

export function renderHelpers(used: ReadonlySet<HelperName>): string[] {
  const needed = new Set<HelperName>();
  const add = (name: HelperName) => {
    needed.add(name);
    for (const dependency of HELPERS[name].requires) add(dependency);
  };
  for (const name of used) add(name);
  return HELPER_ORDER.filter((name) => needed.has(name)).map((name) => HELPERS[name].source);
}
