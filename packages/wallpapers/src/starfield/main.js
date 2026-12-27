const TEXTURE_SIZE = 256;
const TEXTURE_MASK = TEXTURE_SIZE - 1;
const TEXTURE_OCTAVES = 5;

const FAR = 3;
const CLOSE_FAR = 0.6;
const NEAR = 0.04;
const FOCAL = 0.5;
const FLIGHT_SPEED = 0.3;
const ROLL_SPEED = 0.35;
const TRAIL_SECONDS = 0.35;
const MAX_TRAIL = 64;
const STARS_PER_CELL = 0.07;
const CLOSE_SHARE = 0.16;
const MIN_CLOSE_STARS = 40;
const DUST_PER_CELL = 0.014;
const CLOSE_CLEARANCE = 0.02;

const DOT = 0x2e;
const HIGH_DOT = 0x2d9;
const MIDDLE_DOT = 0xb7;
const PLUS = 0x2b;
const ASTERISK = 0x2a;
const AT = 0x40;
const DASH = 0x2d;
const PIPE = 0x7c;
const STAR_GLYPHS = Uint32Array.from([PLUS, ASTERISK, AT]);
const STAR_SIZES = Float32Array.from([1.1, 2, 3]);
const DOTS = Uint32Array.from([HIGH_DOT, MIDDLE_DOT, DOT]);
const TRAIL_SIZE = 1.2;
const HALO_SIZE = 2;
const FLARE_SIZE = 4.5;

const TONES = [
  [255, 255, 255],
  [205, 222, 255],
  [170, 196, 255],
  [255, 244, 222],
  [255, 222, 176],
  [255, 196, 150],
];
const NEBULA_SECOND = [30, 120, 160];
const NEBULA_TEXELS = 110;
const NEBULA_DRIFT = 0.06;
const SKY = [1, 2, 6];
const BAND_WIDTH = 0.24;
const BAND_TILT = -0.42;
const BAND_COS = Math.cos(BAND_TILT);
const BAND_SIN = Math.sin(BAND_TILT);
const BAND_DUST = 0.65;
const CORE = [255, 226, 196];
const CORE_GLOW = 0.3;
const CORE_RADIUS = 0.06;

function clampByte(value) {
  return value > 255 ? 255 : value < 0 ? 0 : value | 0;
}

function pack(r, g, b) {
  return (clampByte(r) << 16) | (clampByte(g) << 8) | clampByte(b);
}

function smoothstep(edge0, edge1, value) {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function hash(i, j, seed) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function periodicNoise(x, y, period, seed) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const fx = x - i;
  const fy = y - j;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const i0 = i % period;
  const j0 = j % period;
  const i1 = (i0 + 1) % period;
  const j1 = (j0 + 1) % period;
  const top = hash(i0, j0, seed) + (hash(i1, j0, seed) - hash(i0, j0, seed)) * sx;
  const bottom = hash(i0, j1, seed) + (hash(i1, j1, seed) - hash(i0, j1, seed)) * sx;
  return top + (bottom - top) * sy;
}

function buildTexture(seed) {
  const texture = new Float32Array(TEXTURE_SIZE * TEXTURE_SIZE);
  let low = Infinity;
  let high = -Infinity;
  for (let y = 0; y < TEXTURE_SIZE; y++) {
    for (let x = 0; x < TEXTURE_SIZE; x++) {
      let sum = 0;
      let amplitude = 0.5;
      for (let octave = 0; octave < TEXTURE_OCTAVES; octave++) {
        const period = 6 << octave;
        const u = (x * period) / TEXTURE_SIZE;
        const v = (y * period) / TEXTURE_SIZE;
        sum += amplitude * periodicNoise(u, v, period, seed + octave);
        amplitude *= 0.55;
      }
      texture[y * TEXTURE_SIZE + x] = sum;
      if (sum < low) low = sum;
      if (sum > high) high = sum;
    }
  }
  for (let i = 0; i < texture.length; i++) texture[i] = (texture[i] - low) / (high - low);
  return texture;
}

function sample(texture, x, y) {
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  const tx = x - fx;
  const ty = y - fy;
  const x0 = fx & TEXTURE_MASK;
  const x1 = (fx + 1) & TEXTURE_MASK;
  const y0 = (fy & TEXTURE_MASK) * TEXTURE_SIZE;
  const y1 = ((fy + 1) & TEXTURE_MASK) * TEXTURE_SIZE;
  const a = texture[y0 + x0];
  const top = a + (texture[y0 + x1] - a) * tx;
  const c = texture[y1 + x0];
  const bottom = c + (texture[y1 + x1] - c) * tx;
  return top + (bottom - top) * ty;
}

function createField(ctx) {
  const { cols, rows, aspect } = ctx;
  const focal = rows * FOCAL;
  const stars = cols * rows * STARS_PER_CELL;
  const closeCount = Math.max(MIN_CLOSE_STARS, Math.ceil(stars * CLOSE_SHARE));
  const capacity = closeCount + Math.max(8, Math.ceil(stars * (1 - CLOSE_SHARE)));
  const dustCount = Math.ceil(cols * rows * DUST_PER_CELL);
  const field = {
    cols,
    rows,
    aspect,
    focal,
    centerX: cols / 2,
    centerY: rows / 2,
    halfWidth: (cols * aspect) / 2 / focal,
    halfHeight: rows / 2 / focal,
    capacity,
    closeCount,
    x: new Float32Array(capacity),
    y: new Float32Array(capacity),
    z: new Float32Array(capacity),
    mag: new Float32Array(capacity),
    tone: new Uint8Array(capacity),
    dustX: new Float32Array(dustCount),
    dustY: new Float32Array(dustCount),
    dustLevel: new Float32Array(dustCount),
    ink: new Float32Array(cols * rows),
  };
  for (let i = 0; i < capacity; i++) {
    const limit = depthLimit(field, i);
    placeAhead(field, i, ctx.random, Math.max(NEAR, limit * Math.cbrt(ctx.random())));
  }
  const reach = Math.hypot(cols * aspect, rows) / 2;
  const bandWidth = rows * BAND_WIDTH;
  for (let i = 0; i < dustCount; i++) {
    const along = (ctx.random() * 2 - 1) * reach;
    const across =
      ctx.random() < BAND_DUST
        ? (ctx.random() + ctx.random() + ctx.random() - 1.5) * bandWidth
        : (ctx.random() * 2 - 1) * reach;
    field.dustX[i] = along * BAND_COS - across * BAND_SIN;
    field.dustY[i] = along * BAND_SIN + across * BAND_COS;
    field.dustLevel[i] = 0.18 + 0.4 * ctx.random() ** 2;
  }
  return field;
}

function depthLimit(field, i) {
  return i < field.closeCount ? CLOSE_FAR : FAR;
}

function pickLook(field, i, random) {
  field.mag[i] = 0.6 + 0.4 * random();
  field.tone[i] = Math.floor(random() * TONES.length);
}

function placeAhead(field, i, random, depth) {
  const clearance = i < field.closeCount ? CLOSE_CLEARANCE : 0;
  let u;
  let v;
  do {
    u = random() * 2 - 1;
    v = random() * 2 - 1;
  } while (u * u + v * v < clearance);
  field.x[i] = u * field.halfWidth * depth;
  field.y[i] = v * field.halfHeight * depth;
  field.z[i] = depth;
  pickLook(field, i, random);
}

function placeAtEdge(field, i, random, limit) {
  const { cols, rows, aspect, focal, centerX, centerY } = field;
  const z = NEAR * 2 + random() * (limit * 0.5 - NEAR * 2);
  const perimeter = random() * 2 * (cols + rows);
  let sx;
  let sy;
  if (perimeter < cols) {
    sx = perimeter;
    sy = -1;
  } else if (perimeter < 2 * cols) {
    sx = perimeter - cols;
    sy = rows + 1;
  } else if (perimeter < 2 * cols + rows) {
    sx = -1;
    sy = perimeter - 2 * cols;
  } else {
    sx = cols + 1;
    sy = perimeter - 2 * cols - rows;
  }
  field.x[i] = ((sx - centerX) * aspect * z) / focal;
  field.y[i] = ((sy - centerY) * z) / focal;
  field.z[i] = z;
  pickLook(field, i, random);
}

export function setup(ctx) {
  const state = { nebula: buildTexture(41), angle: 0 };
  return resize(ctx, state);
}

export function resize(ctx, state) {
  state.field = createField(ctx);
  return state;
}

function paintNebula(ctx, state, grid, cos, sin) {
  const { field, nebula } = state;
  const { cols, rows, aspect, centerX, centerY } = field;
  const { bg } = grid;
  const tint = ctx.params.tint;
  const tr = (tint >> 16) & 255;
  const tg = (tint >> 8) & 255;
  const tb = tint & 255;
  const scale = NEBULA_TEXELS / rows;
  const bandWidth = NEBULA_TEXELS * BAND_WIDTH;
  const coreRadius = (NEBULA_TEXELS * CORE_RADIUS) ** 2;
  const drift = ctx.time * NEBULA_DRIFT;
  for (let y = 0; y < rows; y++) {
    const dy = (y + 0.5 - centerY) * scale;
    for (let x = 0; x < cols; x++) {
      const dx = (x + 0.5 - centerX) * aspect * scale;
      const wu = dx * cos + dy * sin;
      const wv = dy * cos - dx * sin;
      const across = (wv * BAND_COS - wu * BAND_SIN) / bandWidth;
      const band = Math.exp(-across * across);
      const u = wu + 128;
      const v = wv + 128;
      const cloud = sample(nebula, u, v + drift);
      const mask = smoothstep(0.38, 0.85, sample(nebula, u * 0.4 + 50, v * 0.4 + 90));
      const ridge = 1 - Math.abs(cloud * 2 - 1);
      const density =
        mask * (ridge * ridge * ridge * 0.8 + mask * 0.35) * (0.15 + 0.85 * band) +
        band * band * (0.3 + 0.7 * cloud * cloud);
      const core = CORE_GLOW / (1 + (dx * dx + dy * dy) / coreRadius);
      const hue = sample(nebula, u * 1.7 + 61, v * 1.7 + 17);
      const level = density * 0.42;
      const r = tr + (NEBULA_SECOND[0] - tr) * hue;
      const g = tg + (NEBULA_SECOND[1] - tg) * hue;
      const b = tb + (NEBULA_SECOND[2] - tb) * hue;
      const index = y * cols + x;
      bg[index] = pack(
        SKY[0] + r * level + CORE[0] * core,
        SKY[1] + g * level + CORE[1] * core,
        SKY[2] + b * level + CORE[2] * core,
      );
    }
  }
}

function plot(field, grid, x, y, char, level, tone) {
  if (x < 0 || y < 0 || x >= field.cols || y >= field.rows) return;
  const index = y * field.cols + x;
  if (level <= field.ink[index]) return;
  field.ink[index] = level;
  grid.chars[index] = char;
  grid.fg[index] = pack(tone[0] * level, tone[1] * level, tone[2] * level);
}

function paintDust(field, grid, cos, sin) {
  const { dustX, dustY, dustLevel, aspect, centerX, centerY } = field;
  for (let i = 0; i < dustX.length; i++) {
    const rx = dustX[i] * cos - dustY[i] * sin;
    const ry = dustX[i] * sin + dustY[i] * cos;
    const sy = centerY + ry;
    plot(
      field,
      grid,
      Math.floor(centerX + rx / aspect),
      Math.floor(sy),
      dotAt(sy),
      dustLevel[i],
      TONES[i % TONES.length],
    );
  }
}

function haloAt(field, grid, x, y, strength, tone) {
  const { cols, rows } = field;
  for (let dy = -1; dy <= 1; dy++) {
    const row = y + dy;
    if (row < 0 || row >= rows) continue;
    for (let dx = -2; dx <= 2; dx++) {
      const column = x + dx;
      if (column < 0 || column >= cols) continue;
      const falloff = (dx === 0 && dy === 0 ? 0.3 : 0.12) / (1 + Math.abs(dx) * 0.6 + Math.abs(dy));
      const index = row * cols + column;
      const under = grid.bg[index];
      const amount = strength * falloff;
      grid.bg[index] = pack(
        ((under >> 16) & 255) + tone[0] * amount,
        ((under >> 8) & 255) + tone[1] * amount,
        (under & 255) + tone[2] * amount,
      );
    }
  }
}

function dotAt(y) {
  return DOTS[Math.min(2, Math.floor((y - Math.floor(y)) * 3))];
}

function starGlyph(size, y) {
  if (size < STAR_SIZES[0]) return dotAt(y);
  let step = 1;
  while (step < STAR_SIZES.length && size >= STAR_SIZES[step]) step++;
  return STAR_GLYPHS[step - 1];
}

function paintTrail(field, grid, headX, headY, tailX, tailY, level, tone) {
  const dx = tailX - headX;
  const dy = tailY - headY;
  const steps = Math.min(MAX_TRAIL, Math.round(Math.max(Math.abs(dx), Math.abs(dy) * 3)));
  for (let s = 1; s <= steps; s++) {
    const t = s / (steps + 1);
    const fade = level * 0.7 * (1 - t) ** 1.1;
    if (fade < 0.05) break;
    const px = headX + dx * t;
    const py = headY + dy * t;
    plot(field, grid, Math.floor(px), Math.floor(py), dotAt(py), fade, tone);
  }
}

function paintStar(field, grid, i, sx, sy, size, level) {
  const cx = Math.floor(sx);
  const cy = Math.floor(sy);
  const color = TONES[field.tone[i]];
  plot(field, grid, cx, cy, starGlyph(size, sy), level, color);
  if (size >= HALO_SIZE) haloAt(field, grid, cx, cy, level * Math.min(1, size / 7), color);
  if (size < FLARE_SIZE) return;
  const arm = level * 0.8;
  plot(field, grid, cx - 1, cy, DASH, arm, color);
  plot(field, grid, cx + 1, cy, DASH, arm, color);
  plot(field, grid, cx, cy - 1, PIPE, arm * 0.8, color);
  plot(field, grid, cx, cy + 1, PIPE, arm * 0.8, color);
}

function flyStars(ctx, field, grid, from, to, motion) {
  const { x, y, z, mag, focal, aspect, centerX, centerY, cols, rows } = field;
  const { forward, step, trail, rc, rs } = motion;
  const scaleX = focal / aspect;
  for (let i = from; i < to; i++) {
    const limit = depthLimit(field, i);
    const px = x[i] * rc - y[i] * rs;
    const py = x[i] * rs + y[i] * rc;
    x[i] = px;
    y[i] = py;
    z[i] += step;
    if (forward && z[i] < NEAR) placeAhead(field, i, ctx.random, limit);
    else if (!forward && z[i] > limit) placeAtEdge(field, i, ctx.random, limit);
    const depth = z[i];
    const sx = centerX + (x[i] / depth) * scaleX;
    const sy = centerY + (y[i] / depth) * focal;
    if (sx < -1 || sy < -1 || sx >= cols + 1 || sy >= rows + 1) {
      if (forward) placeAhead(field, i, ctx.random, limit);
      else placeAtEdge(field, i, ctx.random, limit);
      continue;
    }
    const size = mag[i] / depth;
    const fadeIn = smoothstep(limit, limit * 0.7, depth);
    const level = Math.min(1, mag[i] * (0.22 + 0.32 * size)) * fadeIn;
    if (level < 0.04) continue;
    const tailDepth = Math.max(NEAR * 0.5, depth + trail);
    paintTrail(
      field,
      grid,
      sx,
      sy,
      centerX + (x[i] / tailDepth) * scaleX,
      centerY + (y[i] / tailDepth) * focal,
      level * smoothstep(TRAIL_SIZE * 0.6, TRAIL_SIZE * 2.5, size),
      TONES[field.tone[i]],
    );
    paintStar(field, grid, i, sx, sy, size, level);
  }
}

function paintStars(ctx, field, grid) {
  const forward = ctx.params.direction === "forward";
  const travel = FLIGHT_SPEED * ctx.params.speed;
  const rollStep = ctx.params.roll * ROLL_SPEED * ctx.dt;
  const motion = {
    forward,
    step: travel * ctx.dt * (forward ? -1 : 1),
    trail: travel * TRAIL_SECONDS * (forward ? 1 : -1),
    rc: Math.cos(rollStep),
    rs: Math.sin(rollStep),
  };
  const { capacity, closeCount } = field;
  const density = ctx.params.density;
  flyStars(
    ctx,
    field,
    grid,
    closeCount,
    closeCount + Math.floor((capacity - closeCount) * density),
    motion,
  );
  flyStars(ctx, field, grid, 0, Math.ceil(closeCount * density), motion);
}

export function frame(ctx, state, grid) {
  const { field } = state;
  state.angle += ctx.params.roll * ROLL_SPEED * ctx.dt;
  const cos = Math.cos(state.angle);
  const sin = Math.sin(state.angle);
  field.ink.fill(0);
  if (ctx.params.nebula) paintNebula(ctx, state, grid, cos, sin);
  paintDust(field, grid, cos, sin);
  paintStars(ctx, field, grid);
}
