const TEXTURE_SIZE = 256;
const TEXTURE_MASK = TEXTURE_SIZE - 1;
const TEXTURE_OCTAVES = 4;

const HORIZON = 0.68;
const LAMP_X = 0.38;
const LAMP_HEAD = 0.34;
const LAMP_FOOT = 0.86;
const CONE_SLOPE = 0.72;
const SPLASH_CAPACITY = 1200;
const RIPPLE_SECONDS = 0.7;
const CROWN_SECONDS = 0.22;

const SPACE = 0x20;
const UPPER_HALF = 0x2580;
const LOWER_HALF = 0x2584;
const FULL_BLOCK = 0x2588;
const HEAVY_VERTICAL = 0x2503;
const HEAVY_HORIZONTAL = 0x2501;
const HEAVY_DOWN_LEFT = 0x2513;
const VERTICAL = 0x2502;
const DOT = 0x2e;
const COMMA = 0x2c;
const APOSTROPHE = 0x27;
const BACKTICK = 0x60;
const SMALL_O = 0x6f;
const OPEN_PAREN = 0x28;
const CLOSE_PAREN = 0x29;
const DASH = 0x2d;
const TILDE = 0x7e;
const BULLET = 0x2022;

const BULB = 1;
const METAL = 0;

const SKY_TOP = [3, 4, 9];
const SKY_HORIZON = [20, 23, 33];
const CITY_GLOW = [26, 16, 10];
const FAR_BUILDING = [13, 16, 24];
const NEAR_BUILDING = [6, 8, 13];
const WARM_WINDOW = [150, 112, 60];
const COOL_WINDOW = [84, 112, 140];
const BEACON = [190, 40, 36];
const FOG = [40, 46, 60];
const CLOUD = [24, 21, 28];
const WINDOW_SPILL = 0.7;
const ASPHALT = [6, 8, 11];
const GRAIN = [30, 34, 42];
const POLE = [26, 28, 34];

const LAYERS = [
  {
    depth: 1,
    density: 0.016,
    speed: 0.42,
    length: [1, 2],
    char: APOSTROPHE,
    slantChar: [0x2f, 0x5c],
    color: [30, 38, 52],
    lit: 0.35,
  },
  {
    depth: 0.72,
    density: 0.009,
    speed: 0.66,
    length: [2, 3],
    char: 0x254e,
    slantChar: [0x2571, 0x2572],
    color: [48, 59, 76],
    lit: 0.55,
  },
  {
    depth: 0.45,
    density: 0.0045,
    speed: 1.0,
    length: [3, 5],
    char: VERTICAL,
    slantChar: [0x2571, 0x2572],
    color: [78, 92, 112],
    lit: 0.8,
  },
  {
    depth: 0.15,
    density: 0.0014,
    speed: 1.55,
    length: [6, 9],
    char: HEAVY_VERTICAL,
    slantChar: [0x2f, 0x5c],
    color: [122, 138, 162],
    lit: 1,
  },
];
const NEAR_LAYER = LAYERS.length - 1;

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
        sum +=
          amplitude *
          periodicNoise(
            (x * period) / TEXTURE_SIZE,
            (y * period) / TEXTURE_SIZE,
            period,
            octave + 11,
          );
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

function buildSky(layout) {
  const { horizon } = layout;
  const sky = new Float32Array(horizon * 3);
  for (let y = 0; y < horizon; y++) {
    const t = (y / horizon) ** 1.7;
    const glow = smoothstep(0.55, 1, y / horizon);
    for (let c = 0; c < 3; c++) {
      sky[y * 3 + c] = SKY_TOP[c] + (SKY_HORIZON[c] - SKY_TOP[c]) * t + CITY_GLOW[c] * glow;
    }
  }
  return sky;
}

function buildCity(layout, random) {
  const { cols, rows, horizon, sky } = layout;
  const size = cols * rows;
  const city = {
    r: new Float32Array(size),
    g: new Float32Array(size),
    b: new Float32Array(size),
    mask: new Uint8Array(size),
    char: new Uint32Array(size),
    fg: new Uint32Array(size),
    beacons: [],
  };
  const skyline = (minHeight, maxHeight, minWidth, maxWidth, level) => {
    const haze = level === 1 ? 0.55 : 0.25;
    const base = level === 1 ? FAR_BUILDING : NEAR_BUILDING;
    let x = -Math.floor(random() * maxWidth);
    while (x < cols) {
      const width = minWidth + Math.floor(random() * (maxWidth - minWidth + 1));
      const height = Math.round(rows * (minHeight + (maxHeight - minHeight) * random() ** 1.4));
      const top = Math.max(1, horizon - height);
      const lit = 0.12 + random() * 0.3;
      const warmth = random();
      for (let y = top; y < horizon; y++) {
        const mist = smoothstep(horizon - rows * 0.08, horizon, y) * haze;
        for (let cx = Math.max(0, x); cx < Math.min(cols, x + width); cx++) {
          const index = y * cols + cx;
          if (city.mask[index] > level) continue;
          city.mask[index] = level;
          city.r[index] = base[0] + (sky[y * 3] - base[0]) * mist;
          city.g[index] = base[1] + (sky[y * 3 + 1] - base[1]) * mist;
          city.b[index] = base[2] + (sky[y * 3 + 2] - base[2]) * mist;
          city.char[index] = 0;
          const local = cx - x;
          const isWindow = local > 0 && local < width - 1 && local % 2 === 1 && y > top;
          if (!isWindow || hash(cx, y, level * 7 + 3) > lit) continue;
          const tone = hash(cx, y, 91) < warmth ? WARM_WINDOW : COOL_WINDOW;
          const dim = (level === 1 ? 0.32 : 0.62) * (0.55 + 0.45 * hash(cx, y, 17)) * (1 - mist);
          city.char[index] = UPPER_HALF;
          city.fg[index] = pack(tone[0] * dim, tone[1] * dim, tone[2] * dim);
        }
      }
      if (level === 2 && height > rows * 0.14 && x + (width >> 1) >= 0 && top > 4) {
        const mast = Math.min(cols - 1, Math.max(0, x + (width >> 1)));
        const mastHeight = 1 + Math.floor(random() * 3);
        for (let k = 1; k <= mastHeight; k++) {
          const index = (top - k) * cols + mast;
          city.mask[index] = 3;
          city.char[index] = VERTICAL;
          city.fg[index] = pack(NEAR_BUILDING[0] * 3, NEAR_BUILDING[1] * 3, NEAR_BUILDING[2] * 3);
        }
        city.beacons.push((top - mastHeight - 1) * cols + mast, random() * Math.PI * 2);
      }
      x += width + (level === 1 ? 0 : Math.floor(random() * 3));
    }
  };
  skyline(0.08, 0.24, 4, 12, 1);
  skyline(0.04, 0.17, 5, 16, 2);
  return city;
}

function buildLight(layout) {
  const { cols, rows, aspect, lampX, head, foot, horizon } = layout;
  const light = new Float32Array(cols * rows);
  const pool = new Float32Array(cols * rows);
  const haloRadius = Math.max(1.2, rows * 0.03);
  const reach = rows * 0.3;
  const bulbY = head + 0.5;
  const centerX = lampX + 0.5;
  for (let y = 0; y < rows; y++) {
    const dy = y + 0.5 - bulbY;
    for (let x = 0; x < cols; x++) {
      const dx = (x + 0.5 - centerX) * aspect;
      const index = y * cols + x;
      const distance = Math.sqrt(dx * dx + dy * dy) / haloRadius;
      let value = 1 / (1 + distance * distance);
      if (dy > 0 && y <= foot) {
        const half = dy * CONE_SLOPE + 1.2;
        const edge = smoothstep(half, half * 0.45, Math.abs(dx));
        value += (0.5 * edge) / (1 + (dy / reach) ** 2);
      }
      light[index] = value < 0.01 ? 0 : value;
      if (y < horizon) continue;
      const ex = dx / (rows * 0.38);
      const ey = (y + 0.5 - foot) / (rows * 0.11);
      const spot = 1 - ex * ex - ey * ey;
      pool[index] = spot > 0 ? spot * Math.sqrt(spot) : 0;
    }
  }
  return { light, pool };
}

function buildGround(layout, texture) {
  const { cols, rows, horizon, aspect } = layout;
  const depth = new Float32Array(rows);
  const reflect = new Float32Array(cols * rows);
  const grain = new Uint32Array(cols * rows);
  const span = rows - horizon;
  for (let y = horizon; y < rows; y++) {
    const near = (y - horizon + 1) / span;
    depth[y] = near;
    const distance = 1 / near;
    for (let x = 0; x < cols; x++) {
      const index = y * cols + x;
      const worldX = ((x - cols * 0.5) * aspect * distance) / rows;
      const wet = sample(texture, worldX * 22 + 37, distance * 5 + 11);
      const puddle = smoothstep(0.52, 0.6, wet);
      const grazing = 1 - smoothstep(0, 0.5, near);
      reflect[index] = 0.1 + 0.62 * puddle + (0.68 - 0.1 - 0.62 * puddle) * grazing;
      const roll = hash(x, y, 5);
      if (puddle < 0.5 && roll < 0.05 + near * 0.1) {
        grain[index] = roll < 0.03 ? DOT : roll < 0.06 ? COMMA : BACKTICK;
      }
    }
  }
  return { depth, reflect, grain };
}

function buildLamp(layout) {
  const { cols, lampX, head, foot } = layout;
  const cells = [];
  const add = (x, y, char, kind) => {
    if (x >= 0 && x < cols && y >= 0) cells.push(y * cols + x, char, kind);
  };
  const pole = Math.min(cols - 1, lampX + layout.arm);
  const half = layout.shade;
  for (let x = lampX - half + 2; x <= lampX + half - 2; x++) add(x, head - 2, LOWER_HALF, METAL);
  for (let x = lampX - half; x <= lampX + half; x++) add(x, head - 1, FULL_BLOCK, METAL);
  for (let x = lampX + half + 1; x < pole; x++) add(x, head - 1, HEAVY_HORIZONTAL, METAL);
  add(pole, head - 1, HEAVY_DOWN_LEFT, METAL);
  for (let x = lampX - half + 1; x < lampX + half; x++) add(x, head, UPPER_HALF, BULB);
  for (let y = head; y < foot; y++) add(pole, y, HEAVY_VERTICAL, METAL);
  add(pole - 1, foot, LOWER_HALF, METAL);
  add(pole, foot, FULL_BLOCK, METAL);
  add(pole + 1, foot, LOWER_HALF, METAL);
  return Int32Array.from(cells);
}

function buildLayout(ctx, texture) {
  const { cols, rows, aspect } = ctx;
  const horizon = Math.min(rows - 2, Math.max(2, Math.round(rows * HORIZON)));
  const layout = {
    cols,
    rows,
    aspect,
    horizon,
    head: Math.max(2, Math.round(rows * LAMP_HEAD)),
    foot: Math.min(rows - 1, Math.max(horizon + 1, Math.round(rows * LAMP_FOOT))),
    lampX: Math.round(cols * LAMP_X),
    arm: Math.max(4, Math.round(cols * 0.03)),
    shade: Math.max(2, Math.round(cols * 0.013)),
  };
  layout.sky = buildSky(layout);
  layout.city = buildCity(layout, ctx.random);
  Object.assign(layout, buildLight(layout), buildGround(layout, texture));
  layout.lamp = buildLamp(layout);
  layout.sceneR = new Float32Array(cols * horizon);
  layout.sceneG = new Float32Array(cols * horizon);
  layout.sceneB = new Float32Array(cols * horizon);
  return layout;
}

function landingRow(layout, depth) {
  const { horizon, rows } = layout;
  return horizon + (1 - depth) * (rows - 1 - horizon);
}

function createDrops(ctx, layout) {
  const area = ctx.cols * ctx.rows;
  const counts = LAYERS.map((layer) => Math.ceil(area * layer.density));
  const total = counts.reduce((sum, count) => sum + count, 0);
  const drops = {
    counts,
    x: new Float32Array(total),
    y: new Float32Array(total),
    land: new Float32Array(total),
    speed: new Float32Array(total),
    length: new Uint8Array(total),
  };
  let n = 0;
  for (const [index, layer] of LAYERS.entries()) {
    const [shortest, longest] = layer.length;
    for (let k = 0; k < counts[index]; k++, n++) {
      const depth = Math.min(1, Math.max(0, layer.depth + (ctx.random() - 0.5) * 0.26));
      drops.land[n] = landingRow(layout, depth);
      drops.x[n] = ctx.random() * ctx.cols;
      drops.y[n] = ctx.random() * drops.land[n];
      drops.speed[n] = ctx.rows * layer.speed * (0.85 + 0.3 * ctx.random());
      drops.length[n] = shortest + Math.floor(ctx.random() * (longest - shortest + 1));
    }
  }
  return drops;
}

function createSplashes() {
  return {
    x: new Int16Array(SPLASH_CAPACITY),
    y: new Int16Array(SPLASH_CAPACITY),
    age: new Float32Array(SPLASH_CAPACITY),
    near: new Float32Array(SPLASH_CAPACITY),
    ripple: new Uint8Array(SPLASH_CAPACITY),
    alive: new Uint8Array(SPLASH_CAPACITY),
    next: 0,
  };
}

export function setup(ctx) {
  const state = { texture: buildTexture(), drift: 0, splashes: createSplashes() };
  return resize(ctx, state);
}

export function resize(ctx, state) {
  state.layout = buildLayout(ctx, state.texture);
  state.drops = createDrops(ctx, state.layout);
  state.splashes.alive.fill(0);
  return state;
}

function lampRgb(color) {
  return [(color >> 16) & 255, (color >> 8) & 255, color & 255];
}

function paintSky(ctx, state, grid, lamp, flicker) {
  const { layout, texture, drift } = state;
  const { cols, horizon, sky, city, light, sceneR, sceneG, sceneB, rows } = layout;
  const { chars, fg, bg } = grid;
  const showCity = ctx.params.city;
  const fog = ctx.params.fog;
  const scatter = 0.12 + 0.3 * fog;
  const fogTop = horizon - rows * 0.3;
  for (let y = 0; y < horizon; y++) {
    const band = smoothstep(fogTop, horizon, y) * fog;
    const skyR = sky[y * 3];
    const skyG = sky[y * 3 + 1];
    const skyB = sky[y * 3 + 2];
    const fy = y * 1.9;
    const cloudy = 1 - smoothstep(horizon * 0.35, horizon * 0.9, y);
    const cloudY = y * 0.6 + 40;
    for (let x = 0; x < cols; x++) {
      const index = y * cols + x;
      let r = skyR;
      let g = skyG;
      let b = skyB;
      let char = SPACE;
      let window = 0;
      if (showCity && city.mask[index] > 0) {
        r = city.r[index];
        g = city.g[index];
        b = city.b[index];
        char = city.char[index] || SPACE;
        if (char !== SPACE) {
          window = city.fg[index];
          fg[index] = window;
        }
      } else if (cloudy > 0) {
        const cloud =
          cloudy * smoothstep(0.42, 0.85, sample(texture, x * 0.16 + drift * 0.3, cloudY));
        r += CLOUD[0] * cloud;
        g += CLOUD[1] * cloud;
        b += CLOUD[2] * cloud;
      }
      const mist = band * (0.35 + 0.9 * sample(texture, x * 0.35 + drift, fy));
      r += FOG[0] * mist;
      g += FOG[1] * mist;
      b += FOG[2] * mist;
      sceneR[index] = r + ((window >> 16) & 255) * WINDOW_SPILL;
      sceneG[index] = g + ((window >> 8) & 255) * WINDOW_SPILL;
      sceneB[index] = b + (window & 255) * WINDOW_SPILL;
      const beam = light[index];
      chars[index] = char;
      if (beam === 0) {
        bg[index] = pack(r, g, b);
        continue;
      }
      const haze = sample(texture, x * 0.2 + drift * 0.7, y * 0.4 + 140);
      const glow = beam * flicker * (scatter * (0.5 + haze) + mist * 1.4);
      bg[index] = pack(r + lamp[0] * glow, g + lamp[1] * glow, b + lamp[2] * glow);
    }
  }
  if (!showCity) return;
  const { beacons } = city;
  for (let i = 0; i < beacons.length; i += 2) {
    const blink = Math.sin(ctx.time * 1.6 + beacons[i + 1]);
    if (blink < 0.2) continue;
    const index = beacons[i];
    chars[index] = BULLET;
    fg[index] = pack(BEACON[0] * blink, BEACON[1] * blink, BEACON[2] * blink);
  }
}

function paintGround(ctx, state, grid, lamp, flicker) {
  const { layout, texture, drift } = state;
  const { cols, rows, horizon, depth, reflect, grain, pool, light, sceneR, sceneG, sceneB } =
    layout;
  const { lampX, foot } = layout;
  const { chars, fg, bg } = grid;
  const time = ctx.time;
  const fog = ctx.params.fog;
  const scatter = 0.2 + 0.4 * fog;
  const shimmerFrame = Math.floor(time * 5);
  for (let y = horizon; y < rows; y++) {
    const near = depth[y];
    const swing = 0.5 + 1.8 * near;
    const offset = Math.round(
      Math.sin(y * 0.83 + time * 2.7) * swing + Math.sin(y * 2.1 - time * 4.3) * swing * 0.5,
    );
    const mirror = Math.max(0, 2 * horizon - 1 - y) * cols;
    const shade = 0.55 + 0.8 * near;
    const mistBand = fog * (1 - near);
    const streakHalf = 0.8 + near * 2.2;
    const streakCenter = lampX + 0.5 + offset * 0.6;
    const streakLevel = y < foot - 2 ? 0 : smoothstep(foot - 2, foot + 1, y) * (1 - near * 0.35);
    for (let x = 0; x < cols; x++) {
      const index = y * cols + x;
      const wet = reflect[index];
      let sx = x + offset;
      sx = sx < 0 ? 0 : sx >= cols ? cols - 1 : sx;
      const from = mirror + sx;
      const rr = sceneR[from] * wet;
      const rg = sceneG[from] * wet;
      const rb = sceneB[from] * wet;
      const mist =
        mistBand > 0 ? mistBand * sample(texture, x * 0.3 + drift * 1.4, y * 2.3 + 90) : 0;
      const lit =
        (pool[index] * (0.25 + 0.55 * wet) + light[index] * (scatter + mist * 1.4)) * flicker;
      let r = ASPHALT[0] * shade + rr + lamp[0] * lit + FOG[0] * mist;
      let g = ASPHALT[1] * shade + rg + lamp[1] * lit + FOG[1] * mist;
      let b = ASPHALT[2] * shade + rb + lamp[2] * lit + FOG[2] * mist;
      const dx = Math.abs(x + 0.5 - streakCenter);
      let streak = 0;
      if (streakLevel > 0 && dx < streakHalf * 2) {
        const across = 1 - dx / (streakHalf * 2);
        streak = across * across * streakLevel * wet * flicker;
        r += lamp[0] * streak * 0.8;
        g += lamp[1] * streak * 0.8;
        b += lamp[2] * streak * 0.8;
      }
      bg[index] = pack(r, g, b);
      const sheen = (rr + rg + rb) * 0.33 + streak * 140 + lit * 60;
      if (wet > 0.45 && sheen > 16 && hash(x, y, shimmerFrame) < 0.18 + streak * 0.5) {
        chars[index] = hash(x, y, shimmerFrame + 1) < 0.6 ? DASH : TILDE;
        fg[index] = pack(r * 1.7 + 8, g * 1.7 + 8, b * 1.7 + 10);
      } else if (grain[index] !== 0) {
        chars[index] = grain[index];
        fg[index] = pack(GRAIN[0] * shade + r, GRAIN[1] * shade + g, GRAIN[2] * shade + b);
      } else {
        chars[index] = SPACE;
      }
    }
  }
}

function spawnSplash(layout, splashes, x, y, layerIndex) {
  const n = splashes.next;
  splashes.next = (n + 1) % SPLASH_CAPACITY;
  const column = ((Math.floor(x) % layout.cols) + layout.cols) % layout.cols;
  splashes.x[n] = column;
  splashes.y[n] = y;
  splashes.age[n] = 0;
  splashes.near[n] = layerIndex / NEAR_LAYER;
  splashes.ripple[n] = layout.reflect[y * layout.cols + column] > 0.55 ? 1 : 0;
  splashes.alive[n] = 1;
}

function paintRain(ctx, state, grid, lamp, flicker, first, last) {
  const { layout, drops, splashes } = state;
  const { cols, rows, light } = layout;
  const { chars, fg } = grid;
  const fall = ctx.dt * ctx.params.speed;
  const slant = ctx.params.wind * 0.75;
  const slanted = Math.abs(slant) > 0.4;
  let n = 0;
  for (let layerIndex = 0; layerIndex < LAYERS.length; layerIndex++) {
    const count = drops.counts[layerIndex];
    const start = n;
    n += count;
    if (layerIndex < first || layerIndex > last) continue;
    const layer = LAYERS[layerIndex];
    const glyph = slanted ? layer.slantChar[slant > 0 ? 1 : 0] : layer.char;
    const [cr, cg, cb] = layer.color;
    const lit = layer.lit * flicker;
    const active = start + Math.floor(count * ctx.params.rain);
    for (let i = start; i < active; i++) {
      const step = drops.speed[i] * fall;
      let x = drops.x[i] + step * slant;
      let y = drops.y[i] + step;
      const land = drops.land[i];
      if (y >= land) {
        if (layerIndex > 0)
          spawnSplash(layout, splashes, x - (y - land) * slant, Math.floor(land), layerIndex);
        y = -ctx.random() * rows * 0.15;
        x = ctx.random() * cols;
      }
      if (x < 0) x += cols;
      else if (x >= cols) x -= cols;
      drops.x[i] = x;
      drops.y[i] = y;
      const length = drops.length[i];
      const floor = Math.floor(land);
      for (let k = 0; k < length; k++) {
        const cy = Math.floor(y) - k;
        if (cy < 0) break;
        if (cy >= floor) continue;
        const cx = Math.floor(x - k * slant);
        if (cx < 0 || cx >= cols) continue;
        const index = cy * cols + cx;
        const fade = 1 - (k / length) * 0.65;
        const shine = light[index] * lit * 1.6;
        chars[index] = glyph;
        fg[index] = pack(
          (cr + lamp[0] * shine) * fade,
          (cg + lamp[1] * shine) * fade,
          (cb + lamp[2] * shine) * fade,
        );
      }
    }
  }
}

function paintLamp(state, grid, lamp, flicker) {
  const { lamp: cells, light } = state.layout;
  const { chars, fg } = grid;
  for (let i = 0; i < cells.length; i += 3) {
    const index = cells[i];
    chars[index] = cells[i + 1];
    if (cells[i + 2] === BULB) {
      const level = 0.55 + 0.45 * flicker;
      fg[index] = pack(lamp[0] * level + 60, lamp[1] * level + 50, lamp[2] * level + 40);
    } else {
      const shine = Math.min(1, light[index]) * flicker * 0.5;
      fg[index] = pack(
        POLE[0] + lamp[0] * shine,
        POLE[1] + lamp[1] * shine,
        POLE[2] + lamp[2] * shine,
      );
    }
  }
}

function putSplash(grid, layout, x, y, char, r, g, b) {
  if (x < 0 || x >= layout.cols || y < layout.horizon || y >= layout.rows) return;
  const index = y * layout.cols + x;
  grid.chars[index] = char;
  grid.fg[index] = pack(r, g, b);
}

function paintSplashes(ctx, state, grid, lamp, flicker) {
  const { layout, splashes } = state;
  const { pool, cols } = layout;
  for (let n = 0; n < SPLASH_CAPACITY; n++) {
    if (splashes.alive[n] === 0) continue;
    const age = splashes.age[n] + ctx.dt;
    splashes.age[n] = age;
    const ripple = splashes.ripple[n] === 1;
    const span = ripple ? RIPPLE_SECONDS : CROWN_SECONDS;
    if (age >= span) {
      splashes.alive[n] = 0;
      continue;
    }
    const x = splashes.x[n];
    const y = splashes.y[n];
    const near = splashes.near[n];
    const t = age / span;
    const light = pool[y * cols + x] * flicker;
    const fade = (1 - t) * (0.45 + 0.55 * near);
    const r = (70 + lamp[0] * light * 0.9) * fade;
    const g = (82 + lamp[1] * light * 0.9) * fade;
    const b = (100 + lamp[2] * light * 0.9) * fade;
    if (ripple) {
      if (t < 0.12) putSplash(grid, layout, x, y, DOT, r * 1.3, g * 1.3, b * 1.3);
      else if (t < 0.3) putSplash(grid, layout, x, y, SMALL_O, r, g, b);
      else {
        const radius = 1 + Math.floor((t - 0.3) * (2 + 5 * near));
        const open = t < 0.65;
        putSplash(grid, layout, x - radius, y, open ? OPEN_PAREN : DASH, r, g, b);
        putSplash(grid, layout, x + radius, y, open ? CLOSE_PAREN : DASH, r, g, b);
      }
    } else if (t < 0.3) {
      putSplash(grid, layout, x, y, DOT, r * 1.4, g * 1.4, b * 1.4);
    } else if (t < 0.65) {
      putSplash(grid, layout, x - 1, y - 1, BACKTICK, r, g, b);
      putSplash(grid, layout, x + 1, y - 1, APOSTROPHE, r, g, b);
    } else if (near > 0.5) {
      putSplash(grid, layout, x - 2, y, DOT, r * 0.8, g * 0.8, b * 0.8);
      putSplash(grid, layout, x + 2, y, DOT, r * 0.8, g * 0.8, b * 0.8);
    }
  }
}

function flickerAt(time) {
  const buzz = Math.sin(time * 37) * Math.sin(time * 23.3);
  const dip = smoothstep(0.985, 1, Math.sin(time * 0.43) * Math.sin(time * 0.17 + 1));
  return 1 - 0.03 * buzz - 0.45 * dip * (0.5 + 0.5 * Math.sin(time * 61));
}

export function frame(ctx, state, grid) {
  const lamp = lampRgb(ctx.params.lampColor);
  const flicker = flickerAt(ctx.time);
  state.drift -= ctx.dt * (0.3 + ctx.params.wind * 3);
  paintSky(ctx, state, grid, lamp, flicker);
  paintGround(ctx, state, grid, lamp, flicker);
  paintRain(ctx, state, grid, lamp, flicker, 0, NEAR_LAYER - 2);
  paintLamp(state, grid, lamp, flicker);
  paintSplashes(ctx, state, grid, lamp, flicker);
  paintRain(ctx, state, grid, lamp, flicker, NEAR_LAYER - 1, NEAR_LAYER);
}
