const TEXTURE_SIZE = 256;
const TEXTURE_MASK = TEXTURE_SIZE - 1;
const TEXTURE_OCTAVES = 5;

const HORIZON = 0.58;
const WATERLINE = 0.76;
const TOWER_X = 0.7;
const MOON_X = 0.2;
const MOON_Y = 0.15;

const BEAM_PERIOD = 9;
const STRIKE_MIN = 8;
const STRIKE_SPREAD = 12;
const STRIKE_LENGTH = 0.9;
const FLASH_PEAK = 0.5;
const FLASH_AMBIENT = 0.1;
const FLASH_REACH_X = 0.12;
const FLASH_REACH_Y = 0.5;
const SPRAY_CAPACITY = 600;
const CLOUD_SPAN = 200;
const CLOUD_NEAR_DEPTH = 80;
const CLOUD_FAR_STRETCH = 2;
const CLOUD_FAR_WIDTH = 0.6;
const CLOUD_FAR_OFFSET = 90;

const SPACE = 0x20;
const UPPER_HALF = 0x2580;
const LOWER_HALF = 0x2584;
const FULL_BLOCK = 0x2588;
const LEFT_HALF = 0x258c;
const RIGHT_HALF = 0x2590;
const VERTICAL = 0x2502;
const BOLT_DOWN_LEFT = 0x2571;
const BOLT_DOWN_RIGHT = 0x2572;
const DOUBLE_HORIZONTAL = 0x2550;
const SLASH = 0x2f;
const BACKSLASH = 0x5c;
const PIPE = 0x7c;
const UNDERSCORE = 0x5f;
const DASH = 0x2d;
const CARET = 0x5e;
const COMMA = 0x2c;
const DOT = 0x2e;
const HASH = 0x23;
const OPEN_PAREN = 0x28;
const CLOSE_PAREN = 0x29;

const ROCK_MATERIAL = 1;
const TOWER_MATERIAL = 2;
const ROOF_MATERIAL = 3;
const METAL_MATERIAL = 4;
const WALL_MATERIAL = 5;
const SHINGLE_MATERIAL = 6;

const NONE = -1;
const SOLID = 0;
const OVER = 1;
const LAMP = 2;
const MULLION = 3;
const WINDOW = 4;

const CLOUD_VARIANTS = 4;
const CLOUD_LEVELS = 6;
const CLOUD_GLYPHS = codePoints("   ..`',:;!i+*;=%*#+#%@&");
const BEAM_CHARS = codePoints(" .:-=+*#");
const SEA_TILTS = 3;
const SEA_BANDS = 5;
const SEA_GLYPHS = codePoints("  .,_.`-'~=~~^~.  .,`'~,-~-'^`");
const GLINT_CHARS = codePoints("-~=≈");
const FOAM_CHARS = codePoints(".:+*#");
const SPRAY_CHARS = codePoints(".·:°o*");
const TOWER_CHARS = codePoints(" .:-=+*#%@");
const ROOF_CHARS = codePoints(" .:=#");
const WALL_CHARS = codePoints(" .:=#");
const STAR_CHARS = codePoints("..·+*");
const RAILING_CHARS = codePoints("╤═");

const SKY_TOP = [4, 6, 11];
const SKY_HORIZON = [38, 52, 70];
const CLOUD_DARK = [14, 19, 27];
const CLOUD_LIT = [120, 132, 150];
const HALO = [70, 82, 100];
const FLASH = [120, 128, 168];
const SEA_FAR = [22, 32, 44];
const SEA_NEAR = [8, 14, 22];
const WATER_DEEP = [18, 36, 54];
const WATER_CREST = [78, 108, 132];
const FOAM = [178, 198, 214];
const MOON = [232, 228, 208];
const STAR = [150, 164, 190];
const ROCK = [84, 86, 96];
const WHITE_PAINT = [128, 133, 144];
const RED_PAINT = [150, 36, 40];
const DARK_METAL = [36, 38, 44];
const ROOF = [72, 26, 28];
const WALL = [112, 106, 98];
const HOUSE_ROOF = [52, 38, 36];
const WARM = [255, 196, 110];

const FAR_RAIN = {
  density: 0.03,
  speed: [0.5, 0.7],
  length: [1, 2],
  char: 0x2f,
  color: [52, 66, 84],
};
const NEAR_RAIN = {
  density: 0.008,
  speed: [1, 1.4],
  length: [2, 4],
  char: 0x2571,
  color: [96, 116, 140],
};

function codePoints(text) {
  return Uint32Array.from(Array.from(text, (char) => char.codePointAt(0)));
}

function clampByte(value) {
  return value > 255 ? 255 : value < 0 ? 0 : value | 0;
}

function pack(r, g, b) {
  return (clampByte(r) << 16) | (clampByte(g) << 8) | clampByte(b);
}

function packScaled(color, scale) {
  return pack(color[0] * scale, color[1] * scale, color[2] * scale);
}

function clamp01(value) {
  return Math.min(1, Math.max(0, value));
}

function smoothstep(edge0, edge1, value) {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function pick(chars, amount) {
  const index = (clamp01(amount) * chars.length) | 0;
  return chars[index < chars.length ? index : chars.length - 1];
}

function cloudGlyph(amount, grain) {
  const level = (clamp01(amount) * CLOUD_LEVELS) | 0;
  const variant = (grain | 0) % CLOUD_VARIANTS;
  return CLOUD_GLYPHS[Math.min(level, CLOUD_LEVELS - 1) * CLOUD_VARIANTS + variant];
}

function seaGlyph(level, tilt, variant) {
  const band = Math.min((level * SEA_BANDS) | 0, SEA_BANDS - 1);
  const column = tilt < -0.03 ? 0 : tilt > 0.03 ? 2 : 1;
  return SEA_GLYPHS[(variant * SEA_BANDS + band) * SEA_TILTS + column];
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

function buildTexture() {
  const texture = new Float32Array(TEXTURE_SIZE * TEXTURE_SIZE);
  let low = Infinity;
  let high = -Infinity;
  for (let y = 0; y < TEXTURE_SIZE; y++) {
    for (let x = 0; x < TEXTURE_SIZE; x++) {
      let sum = 0;
      let amplitude = 0.5;
      for (let octave = 0; octave < TEXTURE_OCTAVES; octave++) {
        const period = 8 << octave;
        const scale = period / TEXTURE_SIZE;
        sum += amplitude * periodicNoise(x * scale, y * scale, period, octave + 1);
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
  const b = texture[y0 + x1];
  const top = a + (b - a) * tx;
  const c = texture[y1 + x0];
  const bottom = c + (texture[y1 + x1] - c) * tx;
  return top + (bottom - top) * ty;
}

function wrap(value) {
  return value - Math.floor(value / TEXTURE_SIZE) * TEXTURE_SIZE;
}

function buildSkyRows(layout) {
  const { horizon } = layout;
  const depth = new Float32Array(horizon);
  const spread = new Float32Array(horizon);
  const haze = new Float32Array(horizon);
  const color = new Float32Array(horizon * 3);
  for (let y = 0; y < horizon; y++) {
    const height = (horizon - y) / horizon;
    depth[y] = 1 / (height + 0.16);
    spread[y] = Math.sqrt(depth[y]);
    haze[y] = smoothstep(0.25, 0, height);
    const t = (1 - height) ** 1.8;
    for (let c = 0; c < 3; c++) color[y * 3 + c] = SKY_TOP[c] + (SKY_HORIZON[c] - SKY_TOP[c]) * t;
  }
  return { depth, spread, haze, color };
}

function buildSeaRows(layout) {
  const { rows, horizon, aspect } = layout;
  const count = rows - horizon;
  const span = new Float32Array(count);
  const depth = new Float32Array(count);
  const swell = new Float32Array(count);
  const light = new Float32Array(count);
  const nearness = new Float32Array(count);
  const color = new Float32Array(count * 3);
  for (let row = 0; row < count; row++) {
    const near = (row + 0.5) / count;
    const distance = 1 / (near + 0.04);
    const step = 1 / ((near + 0.04) * (near + 0.04) * count);
    depth[row] = distance * 22;
    span[row] = (aspect / count) * distance * 18;
    swell[row] = clamp01((2.4 - step * 22) / 1.4);
    light[row] = 0.4 + 0.6 * Math.sqrt(near);
    nearness[row] = near;
    const t = Math.sqrt(near);
    for (let c = 0; c < 3; c++) color[row * 3 + c] = SEA_FAR[c] + (SEA_NEAR[c] - SEA_FAR[c]) * t;
  }
  return { span, depth, swell, light, nearness, color };
}

function buildMoon(layout, texture) {
  const { cols, rows, aspect, horizon } = layout;
  const size = cols * rows;
  const top = new Int32Array(size).fill(NONE);
  const bottom = new Int32Array(size).fill(NONE);
  const halo = new Float32Array(size);
  const glade = new Float32Array(size);
  const centerX = cols * MOON_X;
  const centerY = rows * MOON_Y;
  const radius = Math.max(0.75, rows * 0.05);
  for (let y = 0; y < horizon; y++) {
    for (let x = 0; x < cols; x++) {
      const dx = (x + 0.5 - centerX) * aspect;
      const dy = y + 0.5 - centerY;
      const distance = Math.sqrt(dx * dx + dy * dy);
      halo[y * cols + x] =
        Math.exp(-Math.max(0, distance - radius) / (rows * 0.07)) * 0.8 +
        Math.exp(-distance / (rows * 0.4)) * 0.3;
      for (let half = 0; half < 2; half++) {
        const sy = y + 0.25 + half * 0.5 - centerY;
        const r2 = (dx * dx + sy * sy) / (radius * radius);
        if (r2 >= 1) continue;
        const limb = Math.sqrt(1 - r2);
        const maria = smoothstep(
          0.5,
          0.7,
          sample(texture, (dx / radius) * 40 + 200, (sy / radius) * 40 + 40),
        );
        const shade = 0.62 + 0.38 * limb - maria * 0.2;
        (half === 0 ? top : bottom)[y * cols + x] = packScaled(MOON, shade);
      }
    }
  }
  const count = rows - horizon;
  for (let y = horizon; y < rows; y++) {
    const near = (y - horizon + 0.5) / count;
    const width = rows * (0.012 + 0.07 * near);
    for (let x = 0; x < cols; x++) {
      const dx = (x + 0.5 - centerX) * aspect;
      glade[y * cols + x] = Math.exp(-(dx * dx) / (width * width)) * (0.45 + 0.55 * (1 - near));
    }
  }
  return { top, bottom, halo, glade, x: centerX, y: centerY, radius };
}

function buildStars(layout) {
  const { cols, horizon } = layout;
  const chars = new Uint32Array(cols * horizon);
  const phase = new Float32Array(cols * horizon);
  for (let y = 0; y < horizon * 0.85; y++) {
    for (let x = 0; x < cols; x++) {
      const roll = hash(x, y, 77);
      if (roll > 0.006) continue;
      chars[y * cols + x] = STAR_CHARS[(hash(x, y, 78) * STAR_CHARS.length) | 0];
      phase[y * cols + x] = hash(x, y, 79) * 6.283;
    }
  }
  return { chars, phase };
}

function createSurface(cols, rows) {
  const height = rows * 2;
  const size = cols * height;
  return {
    cols,
    height,
    color: new Int32Array(size).fill(NONE),
    material: new Uint8Array(size),
    shade: new Float32Array(size),
    glyph: new Uint32Array(size),
  };
}

function paint(surface, layout, bounds, material, shader) {
  const { aspect, towerX } = layout;
  const left = Math.max(0, Math.floor(towerX + bounds.left / aspect) - 1);
  const right = Math.min(surface.cols - 1, Math.ceil(towerX + bounds.right / aspect) + 1);
  const top = Math.max(0, Math.floor(bounds.top * 2) - 1);
  const bottom = Math.min(surface.height - 1, Math.ceil(bounds.bottom * 2) + 1);
  const out = { shade: 0, glyph: SPACE };
  for (let sy = top; sy <= bottom; sy++) {
    const uy = (sy + 0.5) / 2;
    for (let x = left; x <= right; x++) {
      const ux = (x + 0.5 - towerX) * aspect;
      out.shade = 0;
      out.glyph = SPACE;
      const color = shader(ux, uy, out);
      if (color === NONE) continue;
      const i = sy * surface.cols + x;
      surface.color[i] = color;
      surface.material[i] = material;
      surface.shade[i] = out.shade;
      surface.glyph[i] = out.glyph;
    }
  }
}

function cylinderShade(ux, halfWidth) {
  const nx = clamp01(Math.abs(ux) / halfWidth) * Math.sign(ux);
  const nz = Math.sqrt(Math.max(0, 1 - nx * nx));
  return 0.22 + 0.78 * Math.max(0, -0.6 * nx + 0.8 * nz);
}

function slopeGlyph(slopeX, slopeY, height) {
  if (Math.hypot(slopeX, slopeY) < 0.04) return height > 0.6 ? CARET : height > 0.45 ? COMMA : DOT;
  const steepness = Math.abs(slopeX) / (Math.abs(slopeY) + 1e-6);
  if (steepness < 0.5) return slopeY < 0 ? UNDERSCORE : DASH;
  if (steepness > 4) return PIPE;
  return slopeX * slopeY > 0 ? SLASH : BACKSLASH;
}

function buildRock(surface, layout, texture) {
  const { rows, aspect, towerX } = layout;
  const base = layout.towerBase;
  const water = rows * WATERLINE;
  const plateauLeft = rows * 0.17;
  const plateauRight = rows * 0.07;
  const rockTop = (ux) => {
    const out = ux < 0 ? -ux - plateauLeft : ux - plateauRight;
    const slope = ux < 0 ? 2.6 : 3.4;
    const rise = out > 0 ? (out / rows) ** 1.5 * rows * slope : 0;
    const rough =
      (sample(texture, (ux / rows) * 300 + 3, 7.5) - 0.5) * rows * 0.14 +
      (sample(texture, (ux / rows) * 1100 + 11, 31.5) - 0.5) * rows * 0.06 +
      (sample(texture, (ux / rows) * 3200 + 29, 63.5) - 0.5) * rows * 0.02;
    return base - rows * 0.004 + rise + rough * clamp01(out / (rows * 0.04) + 0.15);
  };
  const relief = (ux, uy) =>
    sample(texture, (ux / rows) * 500 + 57, (uy / rows) * 500 + 19) * 0.6 +
    sample(texture, (uy / rows) * 1900 + 5, (ux / rows) * 1900 + 3) * 0.4;
  const shoreline = (ux) =>
    water + (sample(texture, (ux / rows) * 900 + 71, 99.5) - 0.3) * rows * 0.025;
  const step = rows * 0.006;
  const reach = rows * 0.5;
  paint(
    surface,
    layout,
    { left: -reach, right: reach, top: base - rows * 0.06, bottom: water + rows * 0.03 },
    ROCK_MATERIAL,
    (ux, uy, out) => {
      const top = rockTop(ux);
      if (uy < top || uy > shoreline(ux)) return NONE;
      const height = relief(ux, uy);
      const slopeX = relief(ux + step, uy) - relief(ux - step, uy);
      const slopeY = relief(ux, uy + step) - relief(ux, uy - step);
      const facing = clamp01(0.5 - slopeX * 3.2 - slopeY * 2.4);
      const rim = smoothstep(rows * 0.02, 0, uy - top) * 0.45;
      const side = -0.11 * Math.max(-1, Math.min(1, ux / (rows * 0.06)));
      const wet = 1 - 0.5 * smoothstep(water - rows * 0.06, water, uy);
      out.shade = (0.12 + facing * facing * 0.6 + rim * 0.8 + side) * wet;
      out.glyph = slopeGlyph(slopeX, slopeY, height);
      return packScaled(ROCK, out.shade);
    },
  );
  let left = towerX;
  let right = towerX;
  for (let x = 0; x < layout.cols; x++) {
    const top = rockTop((x + 0.5 - towerX) * aspect);
    if (top <= water) {
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
  }
  layout.rockLeft = left;
  layout.rockRight = right;
  layout.water = water;
}

function buildHouse(surface, layout) {
  const { rows } = layout;
  const base = layout.towerBase + rows * 0.004;
  const left = -rows * 0.155;
  const right = -rows * 0.05;
  const wallTop = base - rows * 0.045;
  const peak = base - rows * 0.08;
  const middle = (left + right) / 2;
  const eave = rows * 0.01;
  const chimneyX = left + rows * 0.025;
  paint(
    surface,
    layout,
    {
      left: chimneyX - 0.01 * rows,
      right: chimneyX + 0.01 * rows,
      top: peak - rows * 0.01,
      bottom: base,
    },
    WALL_MATERIAL,
    (ux, uy, out) => {
      if (Math.abs(ux - chimneyX) >= rows * 0.007 || uy <= peak - rows * 0.005) return NONE;
      out.shade = 0.9;
      out.glyph = HASH;
      return packScaled(HOUSE_ROOF, out.shade);
    },
  );
  paint(
    surface,
    layout,
    { left, right, top: wallTop, bottom: base },
    WALL_MATERIAL,
    (ux, uy, out) => {
      if (ux <= left || ux >= right || uy <= wallTop || uy >= base) return NONE;
      out.shade = 0.5 + 0.25 * ((right - ux) / (right - left));
      out.glyph = pick(WALL_CHARS, out.shade + (((uy * 2) | 0) % 2) * 0.12);
      return packScaled(WALL, out.shade);
    },
  );
  paint(
    surface,
    layout,
    { left: left - eave, right: right + eave, top: peak, bottom: wallTop },
    SHINGLE_MATERIAL,
    (ux, uy, out) => {
      const halfSpan = (right - left) / 2 + eave;
      const t = (uy - peak) / (wallTop - peak);
      if (uy < peak || uy > wallTop + 0.5 || Math.abs(ux - middle) >= halfSpan * t) return NONE;
      out.shade = ux < middle ? 1.1 : 0.7;
      out.glyph = ux < middle ? SLASH : BACKSLASH;
      return packScaled(HOUSE_ROOF, out.shade);
    },
  );
  layout.houseWindow = { x: middle, y: (wallTop + base) / 2 };
}

function buildTower(surface, layout) {
  const { rows } = layout;
  const base = layout.towerBase;
  const deck = rows * 0.245;
  const halfBase = rows * 0.032;
  const halfTop = rows * 0.022;
  const deckHalf = halfTop + rows * 0.016;
  const deckTop = deck - rows * 0.012;
  const lanternHalf = rows * 0.015;
  const lanternTop = deck - rows * 0.075;
  const roofHalf = rows * 0.021;
  const roofTop = lanternTop - rows * 0.035;
  paint(
    surface,
    layout,
    { left: -halfBase, right: halfBase, top: deck, bottom: base },
    TOWER_MATERIAL,
    (ux, uy, out) => {
      if (uy < deck || uy > base) return NONE;
      const t = (uy - deck) / (base - deck);
      const halfWidth = halfTop + (halfBase - halfTop) * t;
      if (Math.abs(ux) > halfWidth) return NONE;
      const paintColor = ((t * 5) | 0) % 2 === 0 ? RED_PAINT : WHITE_PAINT;
      const lanternLight = 0.18 * (1 - t) * (1 - t);
      out.shade = Math.min(1.1, cylinderShade(ux, halfWidth) + lanternLight);
      out.glyph = pick(TOWER_CHARS, out.shade);
      return packScaled(paintColor, out.shade);
    },
  );
  paint(
    surface,
    layout,
    { left: -deckHalf, right: deckHalf, top: deckTop, bottom: deck },
    METAL_MATERIAL,
    (ux, uy, out) => {
      if (uy < deckTop || uy > deck + 0.25 || Math.abs(ux) >= deckHalf) return NONE;
      out.shade = 0.6 + 0.6 * cylinderShade(ux, deckHalf);
      out.glyph = DOUBLE_HORIZONTAL;
      return packScaled(DARK_METAL, out.shade);
    },
  );
  paint(
    surface,
    layout,
    { left: -roofHalf, right: roofHalf, top: roofTop, bottom: lanternTop },
    ROOF_MATERIAL,
    (ux, uy, out) => {
      if (uy < roofTop || uy > lanternTop) return NONE;
      const k = (lanternTop - uy) / (lanternTop - roofTop);
      const halfWidth = roofHalf * Math.sqrt(Math.max(0, 1 - k * k));
      if (Math.abs(ux) >= halfWidth) return NONE;
      out.shade = 0.4 + 0.9 * cylinderShade(ux, halfWidth);
      out.glyph = pick(ROOF_CHARS, out.shade * 0.8);
      return packScaled(ROOF, out.shade);
    },
  );
  layout.lantern = { half: lanternHalf, top: lanternTop, bottom: deckTop, deckHalf };
  layout.roofTop = roofTop;
  layout.windows = [0.33, 0.66].map((t) => deck + (base - deck) * t);
}

const MATERIAL_LIGHT = {
  [ROCK_MATERIAL]: 1.25,
  [TOWER_MATERIAL]: 1,
  [ROOF_MATERIAL]: 1.25,
  [METAL_MATERIAL]: 1.85,
  [WALL_MATERIAL]: 1.25,
  [SHINGLE_MATERIAL]: 1.25,
};

const EDGE_GLYPHS = {
  [TOWER_MATERIAL]: [OPEN_PAREN, CLOSE_PAREN],
  [ROOF_MATERIAL]: [SLASH, BACKSLASH],
  [SHINGLE_MATERIAL]: [SLASH, BACKSLASH],
  [WALL_MATERIAL]: [PIPE, PIPE],
};

function scaled(color, scale) {
  return pack(((color >> 16) & 255) * scale, ((color >> 8) & 255) * scale, (color & 255) * scale);
}

function rockRim(surface, x) {
  const { cols, height, material } = surface;
  for (let sy = 0; sy < height; sy++) {
    if (material[sy * cols + x] === ROCK_MATERIAL) return sy;
    if (material[sy * cols + x] !== 0) return -1;
  }
  return -1;
}

function rimGlyph(rims, x) {
  const here = rims[x];
  const left = rims[x - 1] ?? -1;
  const right = rims[x + 1] ?? -1;
  if (left < 0 || right < 0) return here % 2 === 1 ? UNDERSCORE : DASH;
  if (here < left && here < right) return CARET;
  const rise = right - left;
  if (rise <= -2) return SLASH;
  if (rise >= 2) return BACKSLASH;
  return here % 2 === 1 ? UNDERSCORE : DASH;
}

function surfaceCells(surface, layout) {
  const { cols, rows } = layout;
  const { color, material, shade, glyph } = surface;
  const rims = Int32Array.from({ length: cols }, (_, x) => rockRim(surface, x));
  const entries = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const upper = 2 * y * cols + x;
      const lower = upper + cols;
      const top = material[upper];
      const bottom = material[lower];
      if (top === 0 && bottom === 0) continue;
      const index = y * cols + x;
      const rim = rims[x];
      if (rim >= 0 && (rim === 2 * y || rim === 2 * y + 1)) {
        const lit = color[rim * cols + x];
        entries.push([index, rimGlyph(rims, x), scaled(lit, 2.2), 0, OVER]);
        continue;
      }
      if (top !== bottom) {
        if (top !== 0 && bottom !== 0)
          entries.push([index, UPPER_HALF, color[upper], color[lower], SOLID]);
        else if (top !== 0) entries.push([index, UPPER_HALF, color[upper], 0, OVER]);
        else entries.push([index, LOWER_HALF, color[lower], 0, OVER]);
        continue;
      }
      const cell = color[upper];
      const edges = EDGE_GLYPHS[top];
      const openLeft = x === 0 || material[upper - 1] !== top;
      const openRight = x === cols - 1 || material[upper + 1] !== top;
      if (edges !== undefined && (openLeft || openRight)) {
        const kind = top === WALL_MATERIAL ? SOLID : OVER;
        entries.push([
          index,
          openLeft ? edges[0] : edges[1],
          scaled(cell, 1.5),
          scaled(cell, 0.5),
          kind,
        ]);
        continue;
      }
      const light = MATERIAL_LIGHT[top] + 0.35 * shade[upper];
      entries.push([index, glyph[upper], scaled(cell, light), scaled(cell, 0.45), SOLID]);
    }
  }
  return entries;
}

function towerDetails(layout) {
  const { cols, rows, aspect, towerX } = layout;
  const entries = [];
  const inside = (x, y) => x >= 0 && x < cols && y >= 0 && y < rows;
  const { lantern } = layout;
  const top = Math.round(lantern.top);
  const bottom = Math.max(top, Math.round(lantern.bottom) - 1);
  const half = Math.max(1, Math.round(lantern.half / aspect));
  const center = Math.round(towerX);
  for (let y = top; y <= bottom; y++) {
    for (let x = center - half; x < center + half; x++) {
      if (!inside(x, y)) continue;
      const offset = x - center;
      const mullion = (offset === -half || offset === half - 1 || offset === 0) && half > 2;
      entries.push([
        y * cols + x,
        mullion ? VERTICAL : FULL_BLOCK,
        mullion ? packScaled(DARK_METAL, 0.8) : 0,
        0,
        mullion ? MULLION : LAMP,
      ]);
    }
  }
  const railRow = Math.round(lantern.bottom) - 1;
  const railHalf = Math.round(lantern.deckHalf / aspect);
  for (let x = center - railHalf; x < center + railHalf; x++) {
    if (!inside(x, railRow)) continue;
    entries.push([
      railRow * cols + x,
      RAILING_CHARS[(x - center + railHalf) % 2],
      packScaled(DARK_METAL, 2.2),
      0,
      OVER,
    ]);
  }
  const rodTop = Math.round(layout.roofTop - rows * 0.02);
  for (let y = rodTop; y < Math.round(layout.roofTop); y++) {
    if (inside(center, y))
      entries.push([y * cols + center, VERTICAL, packScaled(DARK_METAL, 2.4), 0, OVER]);
  }
  for (const windowY of layout.windows) {
    const y = Math.round(windowY);
    for (const [dx, char] of [
      [-1, RIGHT_HALF],
      [0, LEFT_HALF],
    ]) {
      if (inside(center + dx, y)) entries.push([y * cols + center + dx, char, 0, NONE, WINDOW]);
    }
  }
  const house = layout.houseWindow;
  const houseX = Math.round(towerX + house.x / aspect);
  const houseY = Math.round(house.y);
  for (const [dx, char] of [
    [-1, RIGHT_HALF],
    [0, FULL_BLOCK],
    [1, LEFT_HALF],
  ]) {
    if (inside(houseX + dx, houseY))
      entries.push([houseY * cols + houseX + dx, char, 0, NONE, WINDOW]);
  }
  return entries;
}

function buildStructure(layout, texture) {
  const surface = createSurface(layout.cols, layout.rows);
  buildRock(surface, layout, texture);
  buildHouse(surface, layout);
  buildTower(surface, layout);
  const entries = surfaceCells(surface, layout);
  const cellBg = new Map(entries.map((entry) => [entry[0], entry[3]]));
  for (const detail of towerDetails(layout)) {
    if (detail[4] === WINDOW) detail[3] = cellBg.get(detail[0]) ?? 0;
    entries.push(detail);
  }
  const count = entries.length;
  const structure = {
    count,
    index: new Int32Array(count),
    char: new Uint32Array(count),
    fg: new Int32Array(count),
    bg: new Int32Array(count),
    kind: new Uint8Array(count),
  };
  entries.forEach(([index, char, fg, bg, kind], i) => {
    structure.index[i] = index;
    structure.char[i] = char;
    structure.fg[i] = fg;
    structure.bg[i] = bg;
    structure.kind[i] = kind;
  });
  return structure;
}

function buildFoam(layout, texture) {
  const { cols, rows, aspect, rockLeft, rockRight, water, horizon } = layout;
  const spread = rows * 0.05;
  const cells = [];
  const top = Math.max(horizon, Math.floor(water - rows * 0.05));
  const bottom = Math.min(rows - 1, Math.ceil(water + rows * 0.12));
  const left = Math.max(0, Math.floor(rockLeft - (spread * 1.5) / aspect));
  const right = Math.min(cols - 1, Math.ceil(rockRight + (spread * 1.5) / aspect));
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const outside = Math.max(0, rockLeft - x, x - rockRight) * aspect;
      const below = Math.max(0, y + 0.5 - water);
      const gap = smoothstep(0.32, 0.62, sample(texture, x * 6 + y * 2 + 13, 71));
      const zone =
        Math.exp(-(outside * outside * 4 + below * below * 2.5) / (spread * spread)) *
        (0.35 + 0.65 * gap);
      const above = Math.max(0, water - y - 0.5) / (rows * 0.05);
      const phase = sample(texture, x * 3 + 151, 29) * Math.PI * 4;
      if (zone > 0.05) cells.push([y * cols + x, zone, above, phase]);
    }
  }
  return {
    count: cells.length,
    index: Int32Array.from(cells, (cell) => cell[0]),
    zone: Float32Array.from(cells, (cell) => cell[1]),
    above: Float32Array.from(cells, (cell) => cell[2]),
    phase: Float32Array.from(cells, (cell) => cell[3]),
  };
}

function buildLayout(ctx, texture) {
  const { cols, rows, aspect } = ctx;
  const horizon = Math.max(1, Math.min(rows - 1, Math.round(rows * HORIZON)));
  const layout = {
    cols,
    rows,
    aspect,
    horizon,
    towerX: Math.round(cols * TOWER_X),
    towerBase: rows * 0.535,
  };
  layout.sky = buildSkyRows(layout);
  layout.sea = buildSeaRows(layout);
  layout.moon = buildMoon(layout, texture);
  layout.stars = buildStars(layout);
  layout.structure = buildStructure(layout, texture);
  layout.foam = buildFoam(layout, texture);
  layout.lamp = {
    x: layout.towerX,
    y: (layout.lantern.top + layout.lantern.bottom) / 2,
  };
  layout.beamColumn = new Float32Array(cols);
  return layout;
}

function createRain(ctx, layer) {
  const count = Math.ceil(ctx.cols * ctx.rows * layer.density);
  const [speedMin, speedMax] = layer.speed;
  const [lengthMin, lengthMax] = layer.length;
  const rain = {
    layer,
    count,
    x: new Float32Array(count),
    y: new Float32Array(count),
    speed: new Float32Array(count),
    length: new Uint8Array(count),
  };
  for (let i = 0; i < count; i++) {
    rain.x[i] = ctx.random() * ctx.cols;
    rain.y[i] = ctx.random() * ctx.rows;
    rain.speed[i] = ctx.rows * (speedMin + (speedMax - speedMin) * ctx.random());
    rain.length[i] = lengthMin + Math.floor(ctx.random() * (lengthMax - lengthMin + 1));
  }
  return rain;
}

function createSpray() {
  return {
    x: new Float32Array(SPRAY_CAPACITY),
    y: new Float32Array(SPRAY_CAPACITY),
    vx: new Float32Array(SPRAY_CAPACITY),
    vy: new Float32Array(SPRAY_CAPACITY),
    life: new Float32Array(SPRAY_CAPACITY),
    span: new Float32Array(SPRAY_CAPACITY),
    next: 0,
  };
}

export function setup(ctx) {
  const state = {
    texture: buildTexture(),
    cloudNear: 0,
    cloudFar: 0,
    cloudDrift: 0,
    chopX: 0,
    chopZ: 0,
    swell: 0,
    foamPhase: 0,
    beamAngle: 1.2,
    untilStrike: STRIKE_MIN + STRIKE_SPREAD * ctx.random(),
    sinceStrike: Infinity,
    untilSurge: 1,
    sinceSurge: Infinity,
    beam: {
      x: 0,
      y: 0,
      aspect: 1,
      dir: 1,
      reach: 1,
      width: 1,
      spread: 0,
      strength: 0,
      glare: 0,
      glareRadius: 1,
      r: 0,
      g: 0,
      b: 0,
    },
    spray: createSpray(),
  };
  return resize(ctx, state);
}

export function resize(ctx, state) {
  state.layout = buildLayout(ctx, state.texture);
  state.farRain = createRain(ctx, FAR_RAIN);
  state.nearRain = createRain(ctx, NEAR_RAIN);
  state.bolt = {
    x: new Int16Array(ctx.rows),
    top: 0,
    bottom: 0,
    branch: new Int16Array(ctx.rows),
    branchTop: 0,
    branchBottom: 0,
    centerX: 0,
    centerY: 0,
  };
  state.sinceStrike = Infinity;
  state.spray.life.fill(0);
  return state;
}

function pulse(t, start, decay, peak) {
  return t < start ? 0 : peak * Math.exp(-(t - start) / decay);
}

function flashAt(t) {
  if (t > STRIKE_LENGTH) return 0;
  return Math.min(1, pulse(t, 0, 0.06, 1) + pulse(t, 0.15, 0.05, 0.6) + pulse(t, 0.33, 0.12, 0.85));
}

function flashGlow(state, flash, x, y) {
  const { bolt, layout } = state;
  const dx = (x - bolt.centerX) / (layout.cols * FLASH_REACH_X);
  const dy = (y - bolt.centerY) / (layout.horizon * FLASH_REACH_Y);
  const falloff = 1 / (1 + dx * dx + dy * dy);
  return flash * FLASH_PEAK * (FLASH_AMBIENT + (1 - FLASH_AMBIENT) * falloff * falloff);
}

function boltStart(layout, top, towerLeft, roll) {
  const { cols, aspect, moon } = layout;
  const low = cols * 0.04;
  const high = Math.max(low + 1, towerLeft - cols * 0.04);
  const drift = Math.max(0, moon.y + moon.radius - top);
  const reach = moon.radius / aspect + drift + 1;
  const gapLow = Math.max(low, moon.x - reach);
  const gapHigh = Math.min(high, moon.x + reach);
  const gap = Math.max(0, gapHigh - gapLow);
  if (high - low - gap < 1) return Math.floor(low + roll * (high - low));
  const x = low + roll * (high - low - gap);
  return Math.floor(x >= gapLow ? x + gap : x);
}

function strike(ctx, state) {
  const { bolt, layout } = state;
  const { horizon } = layout;
  const towerLeft = layout.towerX - (layout.rows * 0.2) / layout.aspect;
  const top = Math.floor(horizon * (0.1 + 0.25 * ctx.random()));
  let x = boltStart(layout, top, towerLeft, ctx.random());
  let drift = 0;
  bolt.top = top;
  bolt.bottom = horizon;
  for (let y = top; y < horizon; y++) {
    drift = Math.max(-1, Math.min(1, drift + (ctx.random() - 0.5) * 1.2));
    x += Math.max(-1, Math.min(1, Math.round(drift + (ctx.random() - 0.5) * 1.6)));
    bolt.x[y] = x;
  }
  bolt.centerY = Math.floor((top + horizon) / 2);
  bolt.centerX = bolt.x[bolt.centerY];
  bolt.branchTop = Math.floor(top + (horizon - top) * (0.2 + 0.3 * ctx.random()));
  bolt.branchBottom = Math.min(horizon, bolt.branchTop + Math.floor((horizon - top) * 0.35));
  const side = ctx.random() < 0.5 ? -1 : 1;
  let branchX = bolt.x[bolt.branchTop];
  for (let y = bolt.branchTop; y < bolt.branchBottom; y++) {
    branchX += Math.max(
      -1,
      Math.min(1, side * (ctx.random() < 0.7 ? 1 : 0) + Math.round((ctx.random() - 0.5) * 1.2)),
    );
    bolt.branch[y] = branchX;
  }
  state.sinceStrike = 0;
}

function surge(ctx, state) {
  const { spray, layout } = state;
  const { rockLeft, rockRight, water, rows, aspect } = layout;
  const burst = 90 + Math.floor(ctx.random() * 90);
  const sideBias = ctx.random();
  for (let n = 0; n < burst; n++) {
    const i = spray.next;
    spray.next = (spray.next + 1) % SPRAY_CAPACITY;
    const edge =
      ctx.random() < 0.7
        ? ctx.random() < sideBias
          ? rockLeft
          : rockRight
        : rockLeft + ctx.random() * (rockRight - rockLeft);
    const outward = edge === rockLeft ? -1 : edge === rockRight ? 1 : ctx.random() - 0.5;
    spray.x[i] = edge + (ctx.random() - 0.5) * 6;
    spray.y[i] = water - ctx.random() * 2;
    spray.vx[i] = (outward * (2 + ctx.random() * 10) * rows) / 135 / aspect;
    spray.vy[i] = -rows * (0.15 + ctx.random() * 0.3);
    spray.span[i] = 1 + ctx.random() * 1.1;
    spray.life[i] = spray.span[i];
  }
  state.sinceSurge = 0;
}

function advance(ctx, state) {
  const { params, dt } = ctx;
  const wind = params.wind;
  state.cloudNear = wrap(state.cloudNear + dt * (0.6 + wind * 1.6));
  state.cloudFar = wrap(state.cloudFar + dt * (0.3 + wind * 0.7));
  state.cloudDrift = wrap(state.cloudDrift + dt * 0.15);
  state.chopX = wrap(state.chopX + dt * (0.5 + wind * 0.8));
  state.chopZ = wrap(state.chopZ + dt * (1.2 + wind * 0.8));
  state.swell = (state.swell + dt * (1.3 + wind * 0.4)) % (Math.PI * 2);
  state.foamPhase = wrap(state.foamPhase + dt * (2 + wind));
  state.beamAngle =
    (state.beamAngle + (dt * params.beamSpeed * Math.PI * 2) / BEAM_PERIOD) % (Math.PI * 2);

  state.sinceStrike += dt;
  if (params.lightning > 0) {
    state.untilStrike -= dt * params.lightning;
    if (state.untilStrike <= 0) {
      strike(ctx, state);
      state.untilStrike = STRIKE_MIN + STRIKE_SPREAD * ctx.random();
    }
  }

  state.sinceSurge += dt;
  state.untilSurge -= dt * (0.6 + wind * 0.4);
  if (state.untilSurge <= 0) {
    surge(ctx, state);
    state.untilSurge = 1.2 + ctx.random() * 1.6;
  }
}

function aimBeam(state, color) {
  const { beam, layout } = state;
  beam.r = (color >> 16) & 255;
  beam.g = (color >> 8) & 255;
  beam.b = color & 255;
  const s = Math.sin(state.beamAngle);
  const c = Math.cos(state.beamAngle);
  const side = Math.max(Math.abs(s), 0.12);
  beam.x = layout.lamp.x;
  beam.y = layout.lamp.y;
  beam.aspect = layout.aspect;
  beam.dir = s >= 0 ? 1 : -1;
  beam.reach = layout.cols * layout.aspect * (0.08 + 0.95 * Math.abs(s));
  beam.width = layout.rows * 0.016;
  beam.spread = Math.min(0.8, 0.11 / side);
  beam.strength = 0.45 + 0.55 * Math.max(0, c) + 0.2 * Math.abs(s);
  beam.glare = Math.max(0, c) ** 6;
  beam.glareRadius = layout.rows * 0.05;
  const column = layout.beamColumn;
  const glareWidth = layout.rows * 0.035;
  for (let x = 0; x < layout.cols; x++) {
    const dx = (x + 0.5 - beam.x) * beam.aspect;
    const along = dx * beam.dir;
    const fade = along > 0 ? clamp01(1 - along / beam.reach) : 0;
    column[x] =
      fade * fade * beam.strength * 0.8 +
      beam.glare * Math.exp(-(dx * dx) / (glareWidth * glareWidth)) * 1.6;
  }
}

function beamLight(beam, x, y) {
  const dx = (x + 0.5 - beam.x) * beam.aspect;
  const dy = y + 0.5 - beam.y;
  let light = 0;
  const along = dx * beam.dir;
  if (along > 0 && along < beam.reach) {
    const across = dy / (beam.width + along * beam.spread);
    if (across < 2.4 && across > -2.4) {
      const fade = 1 - along / beam.reach;
      light = Math.exp(-across * across) * fade * fade * beam.strength;
    }
  }
  if (beam.glare > 0.01) {
    const r2 = (dx * dx + dy * dy) / (beam.glareRadius * beam.glareRadius);
    light += beam.glare / (1 + r2);
  }
  return light;
}

function paintSky(ctx, state, grid, flash, moonVisible) {
  const { layout, texture, beam } = state;
  const { cols, horizon, aspect, sky, moon, stars } = layout;
  const { chars, fg, bg } = grid;
  const { r: br, g: bgreen, b: bb } = beam;
  const moonOn = ctx.params.moon;
  const cover = cloudCover(ctx.time);
  const span = (aspect / layout.rows) * CLOUD_SPAN;
  const half = cols / 2;
  const twinkleTime = ctx.time * 3;
  for (let y = 0; y < horizon; y++) {
    const depth = sky.depth[y];
    const nearY = depth * CLOUD_NEAR_DEPTH + state.cloudDrift;
    const spread = sky.spread[y];
    const farY = y * span * CLOUD_FAR_STRETCH + CLOUD_FAR_OFFSET;
    const haze = sky.haze[y];
    const skyR = sky.color[y * 3];
    const skyG = sky.color[y * 3 + 1];
    const skyB = sky.color[y * 3 + 2];
    const row = y * cols;
    for (let x = 0; x < cols; x++) {
      const i = row + x;
      const ux = (x - half) * span;
      const near = sample(texture, ux * spread + state.cloudNear, nearY);
      const far = sample(texture, ux * CLOUD_FAR_WIDTH + state.cloudFar, farY);
      const density = cloudDensity(near, far, haze, cover);
      const halo = moon.halo[i] * moonVisible;
      const lining = Math.min(1, halo * (0.4 + 1.8 * (1 - density)));
      const clearR = skyR + HALO[0] * halo;
      const clearG = skyG + HALO[1] * halo;
      const clearB = skyB + HALO[2] * halo;
      const body = 0.55 + 1.1 * near * far;
      const cloudR = CLOUD_DARK[0] * body + (CLOUD_LIT[0] - CLOUD_DARK[0]) * lining;
      const cloudG = CLOUD_DARK[1] * body + (CLOUD_LIT[1] - CLOUD_DARK[1]) * lining;
      const cloudB = CLOUD_DARK[2] * body + (CLOUD_LIT[2] - CLOUD_DARK[2]) * lining;
      const glow = flashGlow(state, flash, x, y);
      const lightning = glow * (0.05 + 0.55 * density * density);
      let r = clearR + (cloudR - clearR) * density + FLASH[0] * lightning;
      let g = clearG + (cloudG - clearG) * density + FLASH[1] * lightning;
      let b = clearB + (cloudB - clearB) * density + FLASH[2] * lightning;
      const texture01 = density * 0.6 + (near - 0.5) * 1.1 + 0.06;
      let char = cloudGlyph(texture01, near * 997 + far * 613);
      const contrast = 1.55 + (far - 0.5) * 0.6;
      let fr = r * contrast + 6;
      let fgr = g * contrast + 7;
      let fb = b * contrast + 9;
      r *= 0.72;
      g *= 0.72;
      b *= 0.74;

      const light = beamLight(beam, x, y);
      if (light > 0.01) {
        const mist = light * (0.5 + 0.7 * near) * (0.7 + 0.5 * density);
        r += br * mist * 0.22;
        g += bgreen * mist * 0.22;
        b += bb * mist * 0.22;
        const beamChar = clamp01(mist * 1.3);
        if (beamChar > 0.15 && beamChar > texture01) char = pick(BEAM_CHARS, beamChar);
        const glow = Math.min(1.1, mist * 1.3);
        fr = fr * (1 - glow * 0.7) + br * glow;
        fgr = fgr * (1 - glow * 0.7) + bgreen * glow;
        fb = fb * (1 - glow * 0.7) + bb * glow;
      }

      if (density < 0.2) {
        const star = stars.chars[i];
        if (star !== 0) {
          const twinkle =
            (0.6 + 0.4 * Math.sin(twinkleTime + stars.phase[i])) * (1 - density / 0.2);
          char = star;
          fr = r + (STAR[0] - r) * twinkle;
          fgr = g + (STAR[1] - g) * twinkle;
          fb = b + (STAR[2] - b) * twinkle;
        }
      }

      chars[i] = char;
      fg[i] = pack(fr, fgr, fb);
      bg[i] = pack(r, g, b);

      if (moonOn) {
        const upper = moon.top[i];
        const lower = moon.bottom[i];
        if (upper !== NONE || lower !== NONE) {
          const veil = smoothstep(0.15, 0.95, density);
          const cell = bg[i];
          const top = upper === NONE ? cell : blend(upper, cell, veil);
          const bottom = lower === NONE ? cell : blend(lower, cell, veil);
          if (veil < 0.85) {
            chars[i] = UPPER_HALF;
            fg[i] = top;
            bg[i] = bottom;
          }
        }
      }
    }
  }
}

function blend(from, to, t) {
  const r = (from >> 16) & 255;
  const g = (from >> 8) & 255;
  const b = from & 255;
  return pack(
    r + (((to >> 16) & 255) - r) * t,
    g + (((to >> 8) & 255) - g) * t,
    b + ((to & 255) - b) * t,
  );
}

function paintSea(ctx, state, grid, flash, moonVisible) {
  const { layout, texture } = state;
  const { cols, rows, horizon, sea, moon } = layout;
  const { chars, fg, bg } = grid;
  const { r: br, g: bgreen, b: bb } = state.beam;
  const chop = 0.75 + ctx.params.wind * 0.25;
  const half = cols / 2;
  const column = layout.beamColumn;
  for (let y = horizon; y < rows; y++) {
    const s = y - horizon;
    const depth = sea.depth[s];
    const span = sea.span[s];
    const swellAmount = sea.swell[s];
    const shade = sea.light[s];
    const near = sea.nearness[s];
    const seaR = sea.color[s * 3];
    const seaG = sea.color[s * 3 + 1];
    const seaB = sea.color[s * 3 + 2];
    const reflect = 0.5 + 0.5 * (1 - near);
    const mirror = Math.max(0, horizon - 1 - Math.floor((y - horizon) * 1.4)) * cols;
    const fresnel = 0.05 + 0.3 * (1 - near) * (1 - near);
    const row = y * cols;
    for (let x = 0; x < cols; x++) {
      const i = row + x;
      const wx = (x - half) * span;
      const warp = sample(texture, wx * 4 + 91, depth * 1.5);
      const phase = depth - state.swell + warp * 9;
      const face = Math.cos(phase) * swellAmount;
      const along = sample(texture, wx * 3 + state.chopX, depth * 2 - state.chopZ) - 0.5;
      const across =
        sample(
          texture,
          wx * 2.4 + depth * 0.9 + 37 - state.chopX * 0.6,
          depth * 2.4 - wx * 1.6 - state.chopZ * 1.2,
        ) - 0.5;
      const ripple = (along + across) * 0.7;
      const tilt = (across - along) * chop + face * 0.04;
      const crest = Math.sin(phase) * swellAmount;
      const height = crest * 0.5 + ripple * chop * (2.3 - swellAmount);
      const level = clamp01(height * 0.75 + 0.45);
      const grain = (across * 1499) & 1;
      let char = seaGlyph(level, tilt, grain);
      const skyward = (0.8 + 0.55 * clamp01(0.5 + tilt * 3 - face * 0.25)) * shade;
      let fr = (WATER_DEEP[0] + (WATER_CREST[0] - WATER_DEEP[0]) * level) * skyward;
      let fgr = (WATER_DEEP[1] + (WATER_CREST[1] - WATER_DEEP[1]) * level * 1.08) * skyward;
      let fb = (WATER_DEEP[2] + (WATER_CREST[2] - WATER_DEEP[2]) * level) * skyward;
      const whitecap =
        clamp01((crest - 0.5) * 3) * clamp01((ripple * chop - 0.06) * 7) * Math.sqrt(near);
      if (whitecap > 0.05) {
        const foam = clamp01(whitecap * 1.4) * 0.8;
        char = pick(FOAM_CHARS, foam * 0.8 - grain * 0.2);
        fr += (FOAM[0] - fr) * foam;
        fgr += (FOAM[1] - fgr) * foam;
        fb += (FOAM[2] - fb) * foam;
      }
      const sparkle = clamp01(height + 0.3);
      const glint =
        (moon.glade[i] * moonVisible * 1.3 + column[x] * reflect) *
        (0.15 + sparkle * sparkle * 1.2);
      if (glint > 0.12) {
        const amount = clamp01(glint);
        const moonShare =
          (moon.glade[i] * moonVisible) / (moon.glade[i] * moonVisible + column[x] + 0.001);
        const lr = MOON[0] * moonShare + br * (1 - moonShare);
        const lg = MOON[1] * moonShare + bgreen * (1 - moonShare);
        const lb = MOON[2] * moonShare + bb * (1 - moonShare);
        char = pick(GLINT_CHARS, amount - grain * 0.3);
        fr += (lr - fr) * amount;
        fgr += (lg - fgr) * amount;
        fb += (lb - fb) * amount;
      }
      const glow = flashGlow(state, flash, x, horizon);
      chars[i] = char;
      fg[i] = pack(fr + glow * 40, fgr + glow * 44, fb + glow * 56);
      const swellShade = 1 + (level - 0.45) * 0.4 * near + face * 0.12 * near;
      const mirrorX = Math.min(cols - 1, Math.max(0, x + Math.round(ripple * 12)));
      const sky = bg[mirror + mirrorX];
      bg[i] = pack(
        (seaR + FLASH[0] * glow * 0.15) * swellShade + ((sky >> 16) & 255) * fresnel,
        (seaG + FLASH[1] * glow * 0.15) * swellShade + ((sky >> 8) & 255) * fresnel,
        (seaB + FLASH[2] * glow * 0.15) * swellShade + (sky & 255) * fresnel,
      );
    }
  }
}

function paintBolt(state, grid, flash) {
  if (flash < 0.12) return;
  const { bolt, layout } = state;
  const { cols, rows } = layout;
  const color = pack(200 + 55 * flash, 205 + 50 * flash, 255);
  const branchColor = pack(150 * flash + 60, 155 * flash + 60, 230 * flash + 25);
  const drawPath = (path, top, bottom, ink) => {
    for (let y = top; y < bottom; y++) {
      const x = path[y];
      if (x < 1 || x >= cols - 1 || y >= rows) continue;
      const next = y + 1 < bottom ? path[y + 1] : x;
      const char = next > x ? BOLT_DOWN_RIGHT : next < x ? BOLT_DOWN_LEFT : VERTICAL;
      const i = y * cols + x;
      grid.chars[i] = char;
      grid.fg[i] = ink;
      grid.bg[i] = blend(grid.bg[i], 0x8088c8, flash * 0.6);
      grid.bg[i - 1] = blend(grid.bg[i - 1], 0x6068a8, flash * 0.35);
      grid.bg[i + 1] = blend(grid.bg[i + 1], 0x6068a8, flash * 0.35);
    }
  };
  drawPath(bolt.x, bolt.top, bolt.bottom, color);
  drawPath(bolt.branch, bolt.branchTop, bolt.branchBottom, branchColor);
}

function paintRain(ctx, state, grid, rain, flash) {
  const { layout, beam } = state;
  const { cols, rows, aspect } = layout;
  const { dt } = ctx;
  const { char, color } = rain.layer;
  const active = Math.floor(rain.count * ctx.params.rain);
  const slant = (0.12 + ctx.params.wind * 0.22) / aspect;
  const { r: br, g: bgreen, b: bb } = beam;
  for (let n = 0; n < active; n++) {
    const fall = rain.speed[n] * dt;
    let x = rain.x[n] - fall * slant;
    let y = rain.y[n] + fall;
    if (y >= rows) {
      y -= rows;
      x = ctx.random() * (cols + rows * slant);
    }
    if (x < 0) x += cols + rows * slant;
    rain.x[n] = x;
    rain.y[n] = y;
    const light = Math.min(1.2, beamLight(beam, x, y) * 1.6);
    const glow = flashGlow(state, flash, x, y);
    const ink = pack(
      color[0] + glow * 90 + br * light,
      color[1] + glow * 95 + bgreen * light,
      color[2] + glow * 110 + bb * light,
    );
    const length = rain.length[n];
    for (let k = 0; k < length; k++) {
      const cx = Math.floor(x + k * slant);
      const cy = Math.floor(y - k);
      if (cx < 0 || cx >= cols || cy < 0 || cy >= rows) continue;
      grid.chars[cy * cols + cx] = char;
      grid.fg[cy * cols + cx] = ink;
    }
  }
}

function paintStructure(ctx, state, grid, flash) {
  const { structure } = state.layout;
  const { chars, fg, bg } = grid;
  const beam = state.beam;
  const { r: br, g: bgreen, b: bb } = beam;
  const hot = 0.3 + 0.6 * beam.glare;
  const lamp = pack(br + (255 - br) * hot, bgreen + (255 - bgreen) * hot, bb + (255 - bb) * hot);
  const lampBack = pack(br * 0.6, bgreen * 0.6, bb * 0.6);
  const flicker = 0.88 + 0.12 * Math.sin(ctx.time * 7.3) * Math.sin(ctx.time * 2.1);
  const windowInk = packScaled(WARM, flicker);
  const lit = flashGlow(state, flash, state.layout.towerX, state.layout.horizon) * 0.35;
  for (let n = 0; n < structure.count; n++) {
    const i = structure.index[n];
    const kind = structure.kind[n];
    chars[i] = structure.char[n];
    if (kind === LAMP) {
      fg[i] = lamp;
      bg[i] = lampBack;
    } else if (kind === MULLION) {
      fg[i] = structure.fg[n];
      bg[i] = lampBack;
    } else if (kind === WINDOW) {
      fg[i] = windowInk;
      bg[i] = lit > 0 ? blend(structure.bg[n], 0xc8d0f0, lit) : structure.bg[n];
    } else if (lit > 0) {
      fg[i] = blend(structure.fg[n], 0xc8d0f0, lit);
      if (kind === SOLID) bg[i] = blend(structure.bg[n], 0xc8d0f0, lit);
    } else {
      fg[i] = structure.fg[n];
      if (kind === SOLID) bg[i] = structure.bg[n];
    }
  }
}

function paintFoam(state, grid) {
  const { layout, texture } = state;
  const { foam, cols } = layout;
  const swash = Math.exp(-state.sinceSurge * 1.6);
  for (let n = 0; n < foam.count; n++) {
    const i = foam.index[n];
    const x = i % cols;
    const y = (i - x) / cols;
    const churn =
      sample(texture, x * 7 + state.foamPhase, y * 11 + state.foamPhase * 0.4) * 0.6 +
      sample(texture, x * 2 - state.foamPhase * 0.6, y * 5 + 40) * 0.4;
    const reach = foam.above[n] > 0 ? Math.max(0, swash * 1.4 - foam.above[n]) : 1;
    const breaking = 0.5 + 0.5 * Math.sin(state.swell * 2 + foam.phase[n]);
    const zone = foam.zone[n] * (0.5 + 0.7 * breaking);
    const amount = zone * reach * (churn * 1.6 - 0.2) + swash * zone * 0.3;
    if (amount < 0.3) continue;
    const level = clamp01((amount - 0.3) * 2);
    grid.chars[i] = pick(FOAM_CHARS, level);
    grid.fg[i] = pack(
      90 + (FOAM[0] - 90) * level,
      110 + (FOAM[1] - 110) * level,
      130 + (FOAM[2] - 130) * level,
    );
    if (level > 0.5) grid.bg[i] = blend(grid.bg[i], 0x2c3a48, level - 0.5);
  }
}

function paintSpray(ctx, state, grid) {
  const { spray, layout } = state;
  const { cols, rows } = layout;
  const gravity = rows * 0.5;
  const { dt } = ctx;
  for (let i = 0; i < SPRAY_CAPACITY; i++) {
    if (spray.life[i] <= 0) continue;
    spray.life[i] -= dt;
    spray.vy[i] += gravity * dt;
    spray.x[i] += spray.vx[i] * dt;
    spray.y[i] += spray.vy[i] * dt;
    const x = Math.floor(spray.x[i]);
    const y = Math.floor(spray.y[i]);
    if (x < 0 || x >= cols || y < 0 || y >= rows || spray.y[i] > layout.water + 1) continue;
    const age = clamp01(spray.life[i] / spray.span[i]);
    grid.chars[y * cols + x] = pick(SPRAY_CHARS, age);
    grid.fg[y * cols + x] = pack(120 + 120 * age, 138 + 106 * age, 160 + 92 * age);
  }
}

export function frame(ctx, state, grid) {
  advance(ctx, state);
  aimBeam(state, ctx.params.beamColor);
  const flash = flashAt(state.sinceStrike);
  const { moon } = state.layout;
  const moonCover = ctx.params.moon ? cloudCoverAt(ctx, state, moon.x, moon.y) : 1;
  const moonVisible = 1 - smoothstep(0.25, 0.8, moonCover);

  paintSky(ctx, state, grid, flash, moonVisible);
  paintSea(ctx, state, grid, flash, moonVisible);
  paintBolt(state, grid, flash);
  paintRain(ctx, state, grid, state.farRain, flash);
  paintStructure(ctx, state, grid, flash);
  paintFoam(state, grid);
  paintSpray(ctx, state, grid);
  paintRain(ctx, state, grid, state.nearRain, flash);
}

function cloudCoverAt(ctx, state, x, y) {
  const { layout, texture } = state;
  const row = Math.max(0, Math.min(layout.horizon - 1, Math.floor(y)));
  const { depth, spread } = layout.sky;
  const span = (layout.aspect / layout.rows) * CLOUD_SPAN;
  const ux = (x - layout.cols / 2) * span;
  const near = sample(
    texture,
    ux * spread[row] + state.cloudNear,
    depth[row] * CLOUD_NEAR_DEPTH + state.cloudDrift,
  );
  const far = sample(
    texture,
    ux * CLOUD_FAR_WIDTH + state.cloudFar,
    row * span * CLOUD_FAR_STRETCH + CLOUD_FAR_OFFSET,
  );
  return cloudDensity(near, far, layout.sky.haze[row], cloudCover(ctx.time));
}

function cloudCover(time) {
  return 0.5 + 0.06 * Math.sin(time * 0.05);
}

function cloudDensity(near, far, haze, cover) {
  const field = (near * 0.45 + far * 0.75) * (1 - haze) + haze * 0.68;
  return smoothstep(cover - 0.12, cover + 0.2, field);
}
