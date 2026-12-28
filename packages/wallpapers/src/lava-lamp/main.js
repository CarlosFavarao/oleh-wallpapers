const MAX_BLOBS = 12;
const SIM_STEP = 1 / 60;
const WARMUP_SECONDS = 150;
const SIZE_RATE = 0.25;
const SPECK_COUNT = 26;

const LAMP_X = 0.635;
const LAMP_FOOT = 0.87;
const LAMP_HEIGHT = 0.8;
const BASE_SHARE = 0.19;
const CAP_SHARE = 0.14;
const TABLE_BACK = 0.75;
const TABLE_FRONT = 0.935;
const WINDOW_LEFT = 0.055;
const WINDOW_RIGHT = 0.37;
const WINDOW_TOP = 0.075;
const WINDOW_BOTTOM = 0.585;

const THRESHOLD = 0.32;
const KERNEL_REACH = 1.75;
const CUBE_THRESHOLD = Math.cbrt(THRESHOLD);
const CENTER_STRIDE = 8;

const SPACE = 0x20;
const LEFT_HALF = 0x258c;
const UPPER_HALF = 0x2580;
const UNDERSCORE = 0x5f;
const DASH = 0x2d;
const TILDE = 0x7e;
const DOT = 0x2e;
const MIDDLE_DOT = 0xb7;
const DEGREE = 0xb0;
const LIGHT_VERTICAL = 0x2502;
const LIGHT_HORIZONTAL = 0x2500;
const DOUBLE_HORIZONTAL = 0x2550;
const SMALL_SQUARE = 0x25aa;

const PLASTER_CHARS = codePoints("  ..,:;");
const GRAIN_CHARS = codePoints(" .-~=≈");
const WAX_CHARS = codePoints(".:;*%#@");
const METAL_CHARS = codePoints(" .:-=");
const STAR_CHARS = codePoints("..·+*");
const MOON_CHARS = codePoints(".:-=+*#%@");

const WALL_ALBEDO = [62, 54, 66];
const FRAME_ALBEDO = [50, 46, 56];
const SILL_ALBEDO = [78, 70, 78];
const WOOD = [92, 56, 36];
const WOOD_FACE = [46, 28, 19];
const PAGES = [206, 190, 156];
const BOOKS = [
  { width: 0.27, height: 0.04, offset: 0, cover: [104, 30, 38], pages: true },
  { width: 0.22, height: 0.048, offset: 0.024, cover: [34, 86, 92], pages: false },
  { width: 0.245, height: 0.034, offset: 0.006, cover: [150, 106, 40], pages: false },
];
const SKY_TOP = [5, 8, 24];
const SKY_MIDDLE = [20, 24, 62];
const SKY_HORIZON = [74, 46, 82];
const BUILDING = [8, 9, 18];
const MOON = [232, 226, 204];
const MOON_DARK = [22, 24, 44];
const MOON_HALO = [52, 62, 104];
const MOONLIGHT = [78, 108, 190];
const CLOUD_DARK = [22, 24, 44];
const CLOUD_LIT = [104, 104, 136];
const WARM_WINDOW = [236, 178, 98];
const COOL_WINDOW = [150, 186, 236];
const HOT = [255, 132, 44];
const WARM_LIQUID = [214, 92, 84];
const WAX_CORE = [255, 176, 96];
const SHEEN = [255, 244, 230];
const METAL = [1, 0.96, 0.9];
const REFLECTION = [170, 186, 220];

function codePoints(text) {
  return Uint32Array.from(Array.from(text, (char) => char.codePointAt(0)));
}

function clampByte(value) {
  return value > 255 ? 255 : value < 0 ? 0 : value | 0;
}

function pack(r, g, b) {
  return (clampByte(r) << 16) | (clampByte(g) << 8) | clampByte(b);
}

function clamp01(value) {
  return Math.min(1, Math.max(0, value));
}

function smoothstep(edge0, edge1, value) {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function pick(chars, amount) {
  const last = chars.length - 1;
  return chars[Math.min(last, Math.max(0, (amount * last + 0.5) | 0))];
}

function channels(color) {
  return [(color >> 16) & 255, (color >> 8) & 255, color & 255];
}

function hash(i, j, seed) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function noise(x, y, seed) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const fx = x - i;
  const fy = y - j;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash(i, j, seed);
  const b = hash(i + 1, j, seed);
  const c = hash(i, j + 1, seed);
  const d = hash(i + 1, j + 1, seed);
  const top = a + (b - a) * sx;
  return top + (c + (d - c) * sx - top) * sy;
}

function fbm(x, y, seed, octaves) {
  let sum = 0;
  let amplitude = 0.5;
  let total = 0;
  for (let octave = 0; octave < octaves; octave++) {
    sum += amplitude * noise(x, y, seed + octave);
    total += amplitude;
    x = x * 2.03 + 17.1;
    y = y * 2.03 - 9.7;
    amplitude *= 0.5;
  }
  return sum / total;
}

function glassHalfWidth(s) {
  if (s < 0.24) return 0.05 + 0.05 * Math.sin((s / 0.24) * (Math.PI / 2));
  const k = (s - 0.24) / 0.76;
  const eased = k < 0.2 ? (k * k) / 0.4 : k - 0.1;
  return 0.1 - (0.056 * eased) / 0.9;
}

function baseHalfWidth(t) {
  if (t < 0.07) return 0.118;
  if (t > 0.93) return 0.056;
  return 0.112 - 0.06 * ((t - 0.07) / 0.86) ** 0.85;
}

function capHalfWidth(c) {
  if (c < 0.12) return 0.051;
  const width = 0.046 - 0.02 * c;
  if (c < 0.8) return width;
  const dome = (c - 0.8) / 0.2;
  return width * Math.sqrt(Math.max(0, 1 - dome * dome));
}

function buildLamp(cols, rows, aspect) {
  const width = cols * aspect;
  const unit = Math.min(rows, width / 1.3);
  const height = unit * LAMP_HEIGHT;
  const foot = rows * LAMP_FOOT;
  const baseTop = foot - height * BASE_SHARE;
  const glassHeight = height * (1 - BASE_SHARE - CAP_SHARE);
  const glassTop = baseTop - glassHeight;
  const capTop = glassTop - height * CAP_SHARE;
  const center = width * LAMP_X;
  const part = new Uint8Array(rows);
  const halfWidth = new Float32Array(rows);
  const along = new Float32Array(rows);
  for (let y = 0; y < rows; y++) {
    const py = y + 0.5;
    if (py > foot || py < capTop) continue;
    if (py > baseTop) {
      part[y] = 1;
      along[y] = (foot - py) / (foot - baseTop);
      halfWidth[y] = height * baseHalfWidth(along[y]);
    } else if (py > glassTop) {
      part[y] = 2;
      along[y] = (baseTop - py) / glassHeight;
      halfWidth[y] = height * glassHalfWidth(along[y]);
    } else {
      part[y] = 3;
      along[y] = (glassTop - py) / (glassTop - capTop);
      halfWidth[y] = height * capHalfWidth(along[y]);
    }
  }
  const maxHalf = height * 0.118;
  return {
    center,
    foot,
    baseTop,
    glassTop,
    glassHeight,
    capTop,
    height,
    unit,
    part,
    halfWidth,
    along,
    glassMax: height * 0.1,
    lightY: baseTop - glassHeight * 0.38,
    left: Math.max(0, Math.floor((center - maxHalf) / aspect) - 1),
    right: Math.min(cols - 1, Math.ceil((center + maxHalf) / aspect) + 1),
    top: Math.max(0, Math.floor(capTop)),
    bottom: Math.min(rows - 1, Math.ceil(foot)),
  };
}

function windowFrame(width, rows, unit) {
  const left = width * WINDOW_LEFT;
  const right = width * WINDOW_RIGHT;
  const top = rows * WINDOW_TOP;
  const bottom = rows * WINDOW_BOTTOM;
  const border = Math.max(1, unit * 0.024);
  const mullion = Math.max(1, unit * 0.013);
  return {
    left,
    right,
    top,
    bottom,
    border,
    mullion,
    middleX: (left + right) / 2,
    middleY: top + (bottom - top) * 0.47,
    sillTop: bottom,
    sillBottom: bottom + unit * 0.028,
    sillOut: unit * 0.03,
  };
}

function skyColor(v, out) {
  if (v < 0.55) {
    const t = v / 0.55;
    for (let c = 0; c < 3; c++) out[c] = SKY_TOP[c] + (SKY_MIDDLE[c] - SKY_TOP[c]) * t;
  } else {
    const t = (v - 0.55) / 0.45;
    for (let c = 0; c < 3; c++) out[c] = SKY_MIDDLE[c] + (SKY_HORIZON[c] - SKY_MIDDLE[c]) * t * t;
  }
}

function skylineHeight(px, win) {
  const span = win.right - win.left;
  const local = (px - win.left) / span;
  const block = Math.floor(local * 13 + noise(local * 3, 1, 41) * 2);
  const roll = hash(block, 7, 3);
  const base = 0.06 + roll * 0.2 + (hash(block, 9, 3) > 0.82 ? 0.12 : 0);
  return base * (win.bottom - win.top);
}

function stackBooks(lamp, rest, unit) {
  let bottom = rest;
  const left = lamp.center + unit * 0.15;
  return BOOKS.map((book) => {
    const top = bottom - book.height * unit;
    const placed = {
      ...book,
      left: left + book.offset * unit,
      right: left + (book.offset + book.width) * unit,
      top,
      bottom,
    };
    bottom = top;
    return placed;
  });
}

function bookAt(books, px, py) {
  for (const book of books) {
    if (px >= book.left && px < book.right && py >= book.top && py < book.bottom) return book;
  }
  return null;
}

function moonPatch(win, px, depth, unit) {
  const reach = 0.9;
  if (depth < 0.04 || depth > reach) return 0;
  const v = 1 - depth / reach;
  const shift = depth * unit * 0.22;
  const left = win.left + shift;
  const width = (win.right - win.left) * (1 + depth * 0.35);
  const u = (px - left) / width;
  if (u <= 0 || u >= 1) return 0;
  const frameU = (win.border / (win.right - win.left)) * 1.1;
  const frameV = (win.border / (win.bottom - win.top)) * 1.1;
  const middleV = 1 - (win.middleY - win.top) / (win.bottom - win.top);
  const softness = 0.012 + depth * 0.03;
  const open =
    smoothstep(frameU, frameU + softness, u) *
    smoothstep(1 - frameU, 1 - frameU - softness, u) *
    smoothstep(frameV, frameV + softness, v) *
    smoothstep(1 - frameV, 1 - frameV - softness, v) *
    smoothstep(0.012, 0.012 + softness, Math.abs(u - 0.5)) *
    smoothstep(0.016, 0.016 + softness, Math.abs(v - middleV));
  return open * 0.17 * (1 - depth * 0.6);
}

function buildRoom(ctx, lamp, windowOn) {
  const { cols, rows, aspect } = ctx;
  const width = cols * aspect;
  const size = cols * rows;
  const unit = lamp.unit;
  const win = windowFrame(width, rows, unit);
  const bgBase = new Float32Array(size * 3);
  const bgLit = new Float32Array(size * 3);
  const fgBase = new Float32Array(size * 3);
  const fgLit = new Float32Array(size * 3);
  const chars = new Uint32Array(size).fill(SPACE);
  const sky = [];
  const stars = [];
  const lights = [];
  const color = [0, 0, 0];
  const tableBack = rows * TABLE_BACK;
  const tableFront = rows * TABLE_FRONT;
  const glowRadius = unit * 0.42;
  const moonX = win.left + (win.middleX - win.left) * 0.42;
  const moonY = win.top + (win.middleY - win.top) * 0.42;
  const moonRadius = unit * 0.042;
  const footDepth = (lamp.foot - tableBack) / (tableFront - tableBack);
  const restDepth = 0.6;
  const rest = tableBack + restDepth * (tableFront - tableBack);
  const books = stackBooks(lamp, rest, unit);
  const topBook = books[books.length - 1];
  const lid = {
    left: topBook.left,
    right: topBook.right,
    top: topBook.top - unit * 0.02,
    bottom: topBook.top,
  };
  const stackRight = Math.max(...books.map((book) => book.right));
  const stackLeft = Math.min(...books.map((book) => book.left));

  for (let y = 0; y < rows; y++) {
    const py = y + 0.5;
    for (let x = 0; x < cols; x++) {
      const px = (x + 0.5) * aspect;
      const index = y * cols + x;
      const o = index * 3;
      const dx = px - lamp.center;
      const dy = py - lamp.lightY;
      const vignette = 1 - 0.55 * ((px / width - 0.55) ** 2 * 1.6 + (py / rows - 0.45) ** 2 * 1.4);
      let albedo = WALL_ALBEDO;
      let ambient = 0.15;
      let lit = 0;
      let glyph = SPACE;
      let ink = 1.3;
      let moon = 0;

      const inWindow =
        windowOn && px > win.left && px < win.right && py > win.top && py < win.bottom;
      const inSill =
        windowOn &&
        py >= win.sillTop &&
        py < win.sillBottom &&
        px > win.left - win.sillOut &&
        px < win.right + win.sillOut;

      const book = bookAt(books, px, py);
      const onLid = px >= lid.left && px < lid.right && py >= lid.top && py < lid.bottom;
      if (book !== null || onLid) {
        const near = 1 / (1 + ((px - lamp.center) / (unit * 0.22)) ** 2);
        if (onLid) {
          albedo = topBook.cover;
          lit = 0.8 * near * (0.6 + 0.4 * (1 - (px - lid.left) / (lid.right - lid.left)));
          ambient = 0.12;
          glyph = py - lid.top < 1 ? UNDERSCORE : hash(x, y, 101) < 0.18 ? DOT : SPACE;
          ink = 1.4;
        } else {
          const across = (px - book.left) / (book.right - book.left);
          const row = (py - book.top) / (book.bottom - book.top);
          const board = book.pages && (py - book.top < 0.9 || book.bottom - py < 0.9);
          albedo = book.pages && !board ? PAGES : book.cover;
          lit = (0.5 + 0.25 * (1 - across)) * near * (1.2 - 0.45 * row);
          ambient = 0.1;
          if (book.pages && !board) {
            glyph = LIGHT_HORIZONTAL;
            ink = 0.72;
          } else if (
            !book.pages &&
            (Math.abs(across - 0.1) < 0.012 || Math.abs(across - 0.9) < 0.012)
          ) {
            glyph = LIGHT_VERTICAL;
            ink = 1.9;
          } else if (!book.pages && Math.abs(row - 0.5) < 0.2 && across > 0.32 && across < 0.68) {
            glyph = (x & 3) === 3 ? SPACE : DASH;
            ink = 1.9;
          } else {
            glyph = hash(x, y, 103) < 0.25 ? DOT : SPACE;
            ink = 1.25;
          }
        }
      } else if (py >= tableBack) {
        const depth = (py - tableBack) / (tableFront - tableBack);
        if (py < tableFront) {
          albedo = WOOD;
          const spread = 0.7 + depth * 0.6;
          const along = (px - lamp.center) / spread;
          const grain = fbm(along * 0.035, depth * 9 + along * 0.004, 11, 3);
          const ring = Math.sin(grain * 26 + along * 0.02);
          const lx = along / unit;
          const lz = (depth - footDepth) * 0.55;
          const above = 0.3;
          lit = 2.6 * ((above * above) / (lx * lx + lz * lz + above * above)) ** 1.5;
          ambient = 0.1 + 0.04 * ring;
          glyph = pick(GRAIN_CHARS, clamp01(0.45 + ring * 0.45 + (grain - 0.5) * 1.2));
          ink = 1.45;
          if (windowOn) moon = moonPatch(win, px, depth, unit);
          const behind = smoothstep(stackRight - unit * 0.02, stackRight + unit * 0.04, px);
          const fade = smoothstep(stackRight + unit * 0.45, stackRight, px);
          const band =
            smoothstep(restDepth - 0.28, restDepth - 0.12, depth) *
            smoothstep(restDepth + 0.08, restDepth, depth);
          const under =
            px > stackLeft &&
            px < stackRight &&
            depth >= restDepth - 0.08 &&
            depth < restDepth + 0.07
              ? 1
              : 0;
          lit *= 1 - 0.75 * Math.max(behind * fade * band, under * 0.8);
          ambient *= 1 - 0.5 * under;
        } else {
          const edgeRow = py < tableFront + 1;
          albedo = WOOD_FACE;
          const across = (px - lamp.center) / (unit * 0.5);
          lit = 0.3 / (1 + across * across);
          ambient = 0.12;
          const grain = fbm(px * 0.04, py * 0.5, 23, 2);
          glyph = edgeRow ? UPPER_HALF : pick(GRAIN_CHARS, grain * 0.8);
          ink = edgeRow ? 2.4 : 1.35;
        }
      } else if (inSill) {
        albedo = SILL_ALBEDO;
        const top = py - win.sillTop < 1;
        lit = (top ? 1.1 : 0.55) / (1 + (dx * dx + dy * dy) / (glowRadius * glowRadius));
        ambient = top ? 0.24 : 0.12;
        glyph = top ? UPPER_HALF : DASH;
        ink = top ? 1.7 : 1.15;
      } else if (inWindow) {
        const ix = px - win.left;
        const iy = py - win.top;
        const toRight = win.right - px;
        const toBottom = win.bottom - py;
        const onBorder =
          ix < win.border || toRight < win.border || iy < win.border || toBottom < win.border;
        const onMullion =
          Math.abs(px - win.middleX) < win.mullion / 2 ||
          Math.abs(py - win.middleY) < win.mullion / 2;
        if (onBorder || onMullion) {
          albedo = FRAME_ALBEDO;
          lit = 0.9 / (1 + (dx * dx + dy * dy) / (glowRadius * glowRadius));
          ambient = 0.2;
          const vertical =
            (ix < win.border ||
              toRight < win.border ||
              Math.abs(px - win.middleX) < win.mullion / 2) &&
            !(iy < win.border || toBottom < win.border);
          const innerEdge =
            Math.abs(ix - win.border) < aspect ||
            Math.abs(toRight - win.border) < aspect ||
            Math.abs(iy - win.border) < 1 ||
            Math.abs(toBottom - win.border) < 1;
          glyph = vertical ? LIGHT_VERTICAL : LIGHT_HORIZONTAL;
          ink = innerEdge ? 1.9 : 1.25;
        } else {
          const v = (py - win.top) / (win.bottom - win.top);
          skyColor(v, color);
          const mdx = px - moonX;
          const mdy = py - moonY;
          const moonDistance = Math.sqrt(mdx * mdx + mdy * mdy) / moonRadius;
          const halo = 0.9 / (1 + moonDistance * moonDistance * 0.5);
          for (let c = 0; c < 3; c++) color[c] += MOON_HALO[c] * halo;
          const sheen = Math.exp(
            -((((px - win.left) * 0.6 + (py - win.top)) / unit - 0.32) ** 2) * 60,
          );
          for (let c = 0; c < 3; c++) color[c] += 10 * sheen;
          const skyline = win.bottom - skylineHeight(px, win);
          if (py > skyline) {
            for (let c = 0; c < 3; c++) color[c] = BUILDING[c] + (color[c] - BUILDING[c]) * 0.18;
            if (x % 3 === 1 && y % 2 === 0 && py > skyline + 1 && hash(x, y, 5) < 0.24) {
              lights.push(index, hash(x, y, 6) < 0.8 ? 0 : 1, hash(x, y, 7));
            }
          } else {
            sky.push(index);
            if (moonDistance < 1) {
              const sx = (mdx + moonRadius * 0.42) / moonRadius;
              const sy = (mdy + moonRadius * 0.2) / moonRadius;
              const shadow = smoothstep(0.92, 1.08, Math.sqrt(sx * sx + sy * sy));
              const relief = 0.85 + 0.15 * fbm(mdx * 0.6, mdy * 0.6, 31, 2);
              const lightness = shadow * relief;
              for (let c = 0; c < 3; c++) {
                const dark = color[c] * 0.7 + MOON_DARK[c] * 0.3;
                color[c] = dark + (MOON[c] - dark) * lightness;
              }
              glyph = lightness > 0.1 ? pick(MOON_CHARS, lightness * relief) : SPACE;
              ink = 1.12;
            } else {
              const roll = hash(x, y, 13);
              if (roll < 0.012 && v < 0.78) stars.push(index, hash(x, y, 14), hash(x, y, 15));
            }
          }
          for (let c = 0; c < 3; c++) {
            bgBase[o + c] = color[c];
            fgBase[o + c] = color[c] * ink;
          }
          chars[index] = glyph;
          continue;
        }
      } else {
        const grain = fbm(px * 0.22, py * 0.32, 3, 3);
        const fleck = hash(x, y, 17);
        glyph = fleck < 0.5 ? pick(PLASTER_CHARS, clamp01((grain - 0.38) * 2.6)) : SPACE;
        ink = 1.32;
        const r2 = (dx * dx + dy * dy) / (glowRadius * glowRadius);
        const halo = Math.exp(-(dx * dx) / (unit * 0.11) ** 2 - (dy * dy) / (unit * 0.3) ** 2);
        lit = 1.15 / (1 + r2) ** 1.25 + 0.7 * halo;
        const corner = Math.exp(-(tableBack - py) / (unit * 0.035));
        lit *= 1 - 0.45 * corner;
        ambient = 0.13 * (1 - 0.4 * corner);
        if (windowOn) {
          const spill =
            Math.exp(-(((px - (win.left + win.right) / 2) / (win.right - win.left)) ** 2) * 2) *
            smoothstep(win.bottom + unit * 0.25, win.top, py);
          ambient += 0.05 * spill;
        }
      }

      const shade = Math.max(0.25, vignette);
      for (let c = 0; c < 3; c++) {
        const base = albedo[c] * ambient * shade + MOONLIGHT[c] * moon;
        const gain = (albedo[c] / 255) * lit * shade;
        bgBase[o + c] = base;
        bgLit[o + c] = gain;
        fgBase[o + c] = base * ink;
        fgLit[o + c] = gain * ink;
      }
      chars[index] = glyph;
    }
  }
  return {
    windowOn,
    bgBase,
    bgLit,
    fgBase,
    fgLit,
    chars,
    sky: Int32Array.from(sky),
    stars: Float32Array.from(stars),
    lights: Float32Array.from(lights),
    moonX,
    moonY,
    moonRadius,
    window: win,
  };
}

function buildScene(ctx, windowOn) {
  const lamp = buildLamp(ctx.cols, ctx.rows, ctx.aspect);
  return {
    cols: ctx.cols,
    rows: ctx.rows,
    aspect: ctx.aspect,
    lamp,
    room: buildRoom(ctx, lamp, windowOn),
    field: new Float32Array(ctx.cols * ctx.rows),
    cover: new Float32Array(ctx.cols * ctx.rows),
  };
}

function createBlobs(random) {
  const blobs = [];
  for (let i = 0; i < MAX_BLOBS; i++) {
    const roll = random();
    const radius = 0.17 + roll * roll * 0.45;
    blobs.push({
      x: random() * 1.6 - 0.8,
      y: random(),
      vx: 0,
      vy: 0,
      heat: random(),
      radius,
      size: 0,
      stretch: 1,
      heating: 0.8 + random() * 0.5,
      wobble: 0.4 + random() * 0.5,
      phase: random() * Math.PI * 2,
    });
  }
  return blobs;
}

function createSpecks(random) {
  const specks = new Float32Array(SPECK_COUNT * 4);
  for (let i = 0; i < SPECK_COUNT; i++) {
    specks[i * 4] = random() * 1.5 - 0.75;
    specks[i * 4 + 1] = random();
    specks[i * 4 + 2] = 0.012 + random() * 0.025;
    specks[i * 4 + 3] = random() * Math.PI * 2;
  }
  return specks;
}

function poolShare(wax) {
  return 0.06 + wax * 0.006;
}

function stepBlobs(state, h, wax) {
  const { blobs } = state;
  const growth = Math.min(1, SIZE_RATE * h * 4);
  state.clock += h;
  state.pool += (poolShare(wax) - state.pool) * growth;
  const clock = state.clock;
  for (let i = 0; i < blobs.length; i++) {
    const blob = blobs[i];
    const target = i < wax ? 1 : 0;
    blob.size += (target - blob.size) * growth;
    const heatZone = smoothstep(0.2, 0.04, blob.y);
    const coolZone = smoothstep(0.7, 0.92, blob.y);
    const exchange = 1 / blob.radius;
    blob.heat +=
      (heatZone *
        0.07 *
        blob.heating *
        (1 + 0.35 * Math.sin(clock * 0.031 * blob.wobble + blob.phase)) *
        exchange *
        (1.2 - blob.heat) +
        coolZone * 0.05 * exchange * (-0.2 - blob.heat)) *
      h;
    const buoyancy = 0.11 * (0.55 + blob.radius * 1.4) * Math.tanh((blob.heat - 0.5) * 8);
    blob.vy += (buoyancy - 1.9 * blob.vy) * h;
    const sway =
      0.09 * Math.sin(clock * 0.11 * blob.wobble + blob.phase) +
      0.06 * Math.sin(clock * 0.27 * blob.wobble + blob.phase * 2.3);
    blob.vx += (sway - 0.12 * blob.x - 1.4 * blob.vx) * h;
    for (let j = 0; j < blobs.length; j++) {
      if (j === i) continue;
      const other = blobs[j];
      const dy = other.y - blob.y;
      const dx = other.x - blob.x;
      const reach = (blob.radius + other.radius) * 0.32;
      if (Math.abs(dy) < reach && Math.abs(dx) < 0.7) {
        const crossing = (blob.vy - other.vy) * dy > 0 ? 1 : 0.3;
        blob.vx -= Math.sign(dx || i - j) * 0.04 * crossing * (1 - Math.abs(dy) / reach) * h;
      }
    }
    blob.y += blob.vy * h;
    blob.x += blob.vx * h;
    const floor = 0.03 + blob.radius * 0.05;
    const ceiling = 0.97 - blob.radius * 0.16;
    if (blob.y < floor) {
      blob.y = floor;
      if (blob.vy < 0) blob.vy = 0;
    } else if (blob.y > ceiling) {
      blob.y = ceiling;
      if (blob.vy > 0) blob.vy = 0;
    }
    if (blob.x > 0.92) {
      blob.x = 0.92;
      blob.vx = Math.min(0, blob.vx);
    } else if (blob.x < -0.92) {
      blob.x = -0.92;
      blob.vx = Math.max(0, blob.vx);
    }
    const speed = Math.abs(blob.vy);
    const pulse = 0.12 * Math.sin(clock * 0.45 * blob.wobble + blob.phase * 3);
    blob.stretch += (1 + Math.min(0.35, speed * 5) + pulse - blob.stretch) * Math.min(1, h * 2);
  }
  const specks = state.specks;
  for (let i = 0; i < SPECK_COUNT; i++) {
    const o = i * 4;
    specks[o + 1] += specks[o + 2] * h * (1.2 - specks[o + 1]);
    specks[o] += Math.sin(clock * 0.7 + specks[o + 3]) * 0.01 * h;
    if (specks[o + 1] > 0.96) {
      state.speckGeneration++;
      specks[o + 1] = 0.03;
      specks[o] = hash(i, state.speckGeneration, 51) * 1.5 - 0.75;
    }
  }
}

function advance(state, seconds, wax) {
  state.pending += seconds;
  while (state.pending >= SIM_STEP) {
    stepBlobs(state, SIM_STEP, wax);
    state.pending -= SIM_STEP;
  }
}

export function setup(ctx) {
  const wax = ctx.params.wax | 0;
  const state = {
    blobs: createBlobs(ctx.random),
    specks: createSpecks(ctx.random),
    speckGeneration: 0,
    clock: 0,
    pending: 0,
    skyClock: 0,
    centers: new Float32Array(MAX_BLOBS * CENTER_STRIDE),
    light: [0, 0, 0],
    sample: new Float64Array(5),
    shade: [0, 0, 0],
    pool: poolShare(wax),
    scene: buildScene(ctx, ctx.params.window),
  };
  for (const [i, blob] of state.blobs.entries()) blob.size = i < wax ? 1 : 0;
  advance(state, WARMUP_SECONDS, wax);
  return state;
}

export function resize(ctx, state) {
  state.scene = buildScene(ctx, ctx.params.window);
  return state;
}

function lampLight(wax, liquid, glow, out) {
  let peak = 1;
  for (let c = 0; c < 3; c++) {
    out[c] = wax[c] * 0.6 + liquid[c] * 0.4 + 55;
    peak = Math.max(peak, out[c]);
  }
  for (let c = 0; c < 3; c++) out[c] = (out[c] / peak) * 255 * glow;
}

function paintRoom(scene, light, grid) {
  const { bgBase, bgLit, fgBase, fgLit, chars } = scene.room;
  const { fg, bg } = grid;
  const [lr, lg, lb] = light;
  const size = scene.cols * scene.rows;
  grid.chars.set(chars);
  for (let i = 0; i < size; i++) {
    const o = i * 3;
    bg[i] = pack(
      bgBase[o] + bgLit[o] * lr,
      bgBase[o + 1] + bgLit[o + 1] * lg,
      bgBase[o + 2] + bgLit[o + 2] * lb,
    );
    fg[i] = pack(
      fgBase[o] + fgLit[o] * lr,
      fgBase[o + 1] + fgLit[o + 1] * lg,
      fgBase[o + 2] + fgLit[o + 2] * lb,
    );
  }
}

function paintSky(scene, clock, grid) {
  const room = scene.room;
  if (!room.windowOn) return;
  const { cols, aspect } = scene;
  const { sky, stars, lights, bgBase, moonX, moonY, moonRadius } = room;
  const win = room.window;
  const cover = scene.cover;
  const drift = clock * 0.35;
  for (let k = 0; k < sky.length; k++) {
    const index = sky[k];
    const x = index % cols;
    const y = (index - x) / cols;
    const px = (x + 0.5) * aspect;
    const py = y + 0.5;
    const v = (py - win.top) / (win.bottom - win.top);
    const band = smoothstep(0.05, 0.3, v) * smoothstep(0.85, 0.55, v);
    const density = fbm(px * 0.045 + drift * 0.11, py * 0.16 + Math.sin(px * 0.02) * 0.6, 61, 3);
    const amount = smoothstep(0.5, 0.78, density) * band * 0.85;
    cover[index] = amount;
    if (amount < 0.01) continue;
    const mdx = px - moonX;
    const mdy = py - moonY;
    const moonlit = 1 / (1 + (mdx * mdx + mdy * mdy) / (moonRadius * moonRadius * 6));
    const o = index * 3;
    const r = CLOUD_DARK[0] + (CLOUD_LIT[0] - CLOUD_DARK[0]) * moonlit;
    const g = CLOUD_DARK[1] + (CLOUD_LIT[1] - CLOUD_DARK[1]) * moonlit;
    const b = CLOUD_DARK[2] + (CLOUD_LIT[2] - CLOUD_DARK[2]) * moonlit;
    const keep = 1 - amount;
    grid.bg[index] = pack(
      bgBase[o] * keep + r * amount,
      bgBase[o + 1] * keep + g * amount,
      bgBase[o + 2] * keep + b * amount,
    );
    const edge = amount > 0.2 && amount < 0.6;
    if (edge) grid.chars[index] = density > 0.62 ? TILDE : DASH;
    if (grid.chars[index] !== SPACE) {
      grid.fg[index] = pack(
        bgBase[o] * keep + r * amount * 1.25,
        bgBase[o + 1] * keep + g * amount * 1.25,
        bgBase[o + 2] * keep + b * amount * 1.3,
      );
    }
  }
  for (let k = 0; k < stars.length; k += 3) {
    const index = stars[k];
    const twinkle = 0.55 + 0.45 * Math.sin(clock * (1.2 + stars[k + 2] * 2.5) + stars[k + 1] * 40);
    const visible = (1 - cover[index]) * twinkle;
    const level = stars[k + 1] * visible;
    if (level < 0.08) continue;
    grid.chars[index] = pick(STAR_CHARS, level);
    const glow = 90 + 150 * level;
    grid.fg[index] = pack(glow * 0.86, glow * 0.9, glow);
  }
  for (let k = 0; k < lights.length; k += 3) {
    const index = lights[k];
    const flicker = hash(index, Math.floor(clock / 9 + lights[k + 2] * 7), 71);
    if (flicker < 0.18) continue;
    const tone = lights[k + 1] === 0 ? WARM_WINDOW : COOL_WINDOW;
    const level = 0.45 + lights[k + 2] * 0.45;
    grid.chars[index] = SMALL_SQUARE;
    grid.fg[index] = pack(tone[0] * level, tone[1] * level, tone[2] * level);
  }
}

function placeBlobs(lamp, state) {
  const { blobs, centers } = state;
  for (let i = 0; i < blobs.length; i++) {
    const blob = blobs[i];
    const visible = blob.radius * lamp.glassMax;
    const half = lamp.height * glassHalfWidth(blob.y);
    const wide = Math.min(visible / Math.sqrt(blob.stretch), half * 0.8);
    const tall = (visible * visible) / wide;
    const motion = Math.min(1, Math.abs(blob.vy) * 12);
    const lead = tall * (1 - 0.15 * motion);
    const trail = tall * (1 + 0.5 * motion);
    const rising = blob.vy > 0;
    const o = i * CENTER_STRIDE;
    centers[o] = lamp.center + blob.x * Math.max(0, half - wide);
    centers[o + 1] = lamp.baseTop - blob.y * lamp.glassHeight;
    centers[o + 2] = 1 / (wide * KERNEL_REACH);
    centers[o + 3] = 1 / ((rising ? lead : trail) * KERNEL_REACH);
    centers[o + 4] = 1 / ((rising ? trail : lead) * KERNEL_REACH);
    centers[o + 5] = blob.size;
    centers[o + 6] = wide;
    centers[o + 7] = tall;
  }
}

function fieldAt(lamp, state, px, py, rowHalf, sample) {
  const centers = state.centers;
  const across = (px - lamp.center) / rowHalf;
  const wave = px * 0.35 + state.clock * 0.2;
  const swell = 1 + 0.2 * Math.sin(wave);
  const crown = 1 - 0.6 * across * across;
  const mound = crown * swell;
  const depth = lamp.glassHeight * state.pool * mound;
  const q = (lamp.baseTop - py) / depth;
  let sum = 0;
  let gx = 0;
  let gy = 0;
  let spanX = 0;
  let spanY = 0;
  if (q < 1 && q > -1) {
    const fall = 1 - q * q;
    const k = 0.9 * fall * fall;
    const dk = -3.6 * q * fall;
    const dMound = ((-1.2 * across) / rowHalf) * swell + crown * 0.07 * Math.cos(wave);
    sum = k;
    gx = (dk * -q * dMound) / mound;
    gy = -dk / depth;
    spanX = k * rowHalf;
    spanY = k * depth;
  }
  for (let o = 0; o < centers.length; o += CENTER_STRIDE) {
    const size = centers[o + 5];
    if (size < 0.02) continue;
    const dy = py - centers[o + 1];
    const scaleX = centers[o + 2];
    const scaleY = dy < 0 ? centers[o + 3] : centers[o + 4];
    const ux = (px - centers[o]) * scaleX;
    const uy = dy * scaleY;
    const d = ux * ux + uy * uy;
    if (d < 1) {
      const fall = 1 - d;
      const k = fall * fall * fall * size;
      const slope = -6 * fall * fall * size;
      sum += k;
      gx += slope * ux * scaleX;
      gy += slope * uy * scaleY;
      spanX += k * centers[o + 6];
      spanY += k * centers[o + 7];
    }
  }
  sample[0] = sum;
  sample[1] = gx;
  sample[2] = gy;
  sample[3] = sum > 0 ? spanX / sum : 1;
  sample[4] = sum > 0 ? spanY / sum : 1;
  return sum;
}

function shadeWax(sample, bulb, wax, liquid, out) {
  const root = Math.cbrt(Math.max(sample[0], THRESHOLD));
  const height = Math.max(0.08, Math.sqrt((root - CUBE_THRESHOLD) / (1 - CUBE_THRESHOLD)));
  const lift = 1 / (6 * (1 - CUBE_THRESHOLD) * height * root * root);
  const sx = -lift * sample[1] * sample[3];
  const sy = -lift * sample[2] * sample[4];
  const length = Math.sqrt(sx * sx + sy * sy + 1);
  const nx = sx / length;
  const ny = sy / length;
  const nz = 1 / length;
  const under = Math.max(0, ny * 0.85 + nz * 0.45);
  const facing = Math.max(0, -0.2 * nx - 0.46 * ny + 0.86 * nz);
  const specular = facing ** 14 * 0.42 * (1 - 0.8 * bulb);
  const core = Math.min(1, height) ** 1.4 * (0.6 + 0.4 * bulb);
  const tone = clamp01(0.1 + 0.55 * core + 0.35 * under * (0.6 + 0.4 * bulb) - 0.35 * (1 - nz));
  for (let c = 0; c < 3; c++) {
    const dark = wax[c] * 0.3 + liquid[c] * 0.14;
    const body =
      tone < 0.6
        ? dark + (wax[c] - dark) * (tone / 0.6)
        : wax[c] + (Math.max(wax[c], WAX_CORE[c]) - wax[c]) * 0.5 * ((tone - 0.6) / 0.4);
    out[c] = body + SHEEN[c] * specular;
  }
  return Math.min(1, tone + specular);
}

function blendEdge(grid, index, r, g, b, coverage) {
  const back = grid.bg[index];
  const br = (back >> 16) & 255;
  const bgG = (back >> 8) & 255;
  const bb = back & 255;
  grid.chars[index] = SPACE;
  grid.bg[index] = pack(
    br + (r - br) * coverage,
    bgG + (g - bgG) * coverage,
    bb + (b - bb) * coverage,
  );
}

function paintGlassRow(scene, state, grid, y, wax, liquid, windowOn) {
  const { lamp, cols, aspect, field } = scene;
  const shade = state.shade;
  const sample = state.sample;
  const { chars, fg, bg } = grid;
  const half = lamp.halfWidth[y];
  const along = lamp.along[y];
  const rise = 1 - along;
  const bulb = Math.exp(-along * 3);
  const depthLight = 0.26 + 0.92 * rise ** 1.6;
  const warmth = 0.4 * rise ** 3;
  const ends = smoothstep(0, 0.08, along) * smoothstep(1, 0.9, along);
  const window = 0.45 + 0.55 * windowOn;
  const py = y + 0.5;
  for (let x = lamp.left; x <= lamp.right; x++) {
    const px = (x + 0.5) * aspect;
    const offset = px - lamp.center;
    const coverage = clamp01((half - Math.abs(offset)) / aspect + 0.5);
    if (coverage <= 0) continue;
    const index = y * cols + x;
    const u = Math.max(-1, Math.min(1, offset / half));
    const nz = Math.sqrt(1 - u * u);
    const value = fieldAt(lamp, state, px, py, half, sample);
    field[index] = value;
    const thick = 0.6 + 0.4 * nz;
    const halo = value < THRESHOLD ? (value / THRESHOLD) ** 2 * 0.22 : 0;
    const hot = Math.exp(-u * u * 2.5 - along * 16) * 0.55;
    const light = depthLight * thick;
    let r =
      (liquid[0] + (WARM_LIQUID[0] - liquid[0]) * warmth) * light + wax[0] * halo + HOT[0] * hot;
    let g =
      (liquid[1] + (WARM_LIQUID[1] - liquid[1]) * warmth) * light + wax[1] * halo + HOT[1] * hot;
    let b =
      (liquid[2] + (WARM_LIQUID[2] - liquid[2]) * warmth) * light + wax[2] * halo + HOT[2] * hot;
    let glyph = SPACE;
    let ink = 1.3;
    let edgeGlyph = 0;
    let first = 0;
    let second = 0;
    if (value > THRESHOLD * 0.3) {
      const gx = sample[1];
      const gy = sample[2];
      const gradient = Math.sqrt(gx * gx + gy * gy) + 1e-6;
      const distance = (value - THRESHOLD) / gradient;
      const spanX = (Math.abs(gx) / gradient) * aspect;
      const spanY = Math.abs(gy) / gradient;
      const whole = distance / (spanX + spanY) + 0.5;
      if (whole > 0) {
        const tone = shadeWax(sample, bulb, wax, liquid, shade);
        if (whole >= 1) {
          r = shade[0];
          g = shade[1];
          b = shade[2];
          glyph = pick(WAX_CHARS, clamp01(tone + (hash(x, y, 91) - 0.5) * 0.25));
          ink = 1.1;
        } else {
          const shiftY = (0.25 * gy) / gradient;
          const shiftX = (0.25 * aspect * gx) / gradient;
          const spanHalfY = spanX + spanY * 0.5;
          const spanHalfX = spanX * 0.5 + spanY;
          const upper = clamp01((distance - shiftY) / spanHalfY + 0.5);
          const lower = clamp01((distance + shiftY) / spanHalfY + 0.5);
          const left = clamp01((distance - shiftX) / spanHalfX + 0.5);
          const right = clamp01((distance + shiftX) / spanHalfX + 0.5);
          if (Math.abs(upper - lower) >= Math.abs(left - right)) {
            edgeGlyph = UPPER_HALF;
            first = upper;
            second = lower;
          } else {
            edgeGlyph = LEFT_HALF;
            first = left;
            second = right;
          }
        }
      }
    }
    const streak = Math.exp(-(((u + 0.5) / 0.14) ** 2)) * 0.17 * window * ends;
    const echo = Math.exp(-(((u - 0.8) / 0.07) ** 2)) * 0.07 * ends;
    const fresnel = Math.abs(u) ** 6 * 0.14;
    const glaze = streak + echo + fresnel;
    const keep = 1 - glaze;
    const sheenR = REFLECTION[0] * glaze;
    const sheenG = REFLECTION[1] * glaze;
    const sheenB = REFLECTION[2] * glaze;
    if (coverage < 1) {
      blendEdge(
        grid,
        index,
        r * 0.8 * keep + sheenR,
        g * 0.8 * keep + sheenG,
        b * 0.8 * keep + sheenB,
        coverage,
      );
      continue;
    }
    if (edgeGlyph !== 0) {
      chars[index] = edgeGlyph;
      fg[index] = pack(
        (r + (shade[0] - r) * first) * keep + sheenR,
        (g + (shade[1] - g) * first) * keep + sheenG,
        (b + (shade[2] - b) * first) * keep + sheenB,
      );
      bg[index] = pack(
        (r + (shade[0] - r) * second) * keep + sheenR,
        (g + (shade[1] - g) * second) * keep + sheenG,
        (b + (shade[2] - b) * second) * keep + sheenB,
      );
      continue;
    }
    if (glyph === SPACE) {
      const swirl = noise(px * 0.9, py * 0.45 - state.clock * 0.06, 83);
      if (swirl > 0.66) glyph = MIDDLE_DOT;
      else if (hash(x, y, 81) < 0.04) glyph = DOT;
    }
    r = r * keep + sheenR;
    g = g * keep + sheenG;
    b = b * keep + sheenB;
    chars[index] = glyph;
    bg[index] = pack(r * 0.84, g * 0.84, b * 0.84);
    fg[index] = pack(r * ink + 8, g * ink + 6, b * ink + 6);
  }
}

function paintMetalRow(scene, grid, y, light, windowOn) {
  const { lamp, cols, aspect } = scene;
  const { chars, fg, bg } = grid;
  const part = lamp.part[y];
  const half = lamp.halfWidth[y];
  const along = lamp.along[y];
  const base = part === 1;
  const glowFromGlass = base ? Math.exp(-(1 - along) / 0.22) * 0.55 : Math.exp(-along / 0.2) * 0.6;
  const tint = base ? HOT : light;
  const groove = base
    ? Math.abs(along - 0.12) < 0.025 || Math.abs(along - 0.86) < 0.025
    : Math.abs(along - 0.15) < 0.05;
  const fade = base
    ? smoothstep(0.02, 0.3, along) * smoothstep(0.98, 0.7, along)
    : smoothstep(0.2, 0.45, along) * smoothstep(1, 0.8, along);
  const shineAt = base ? -0.42 : -0.58;
  const window = (0.35 + 0.65 * windowOn) * fade * 0.45;
  for (let x = lamp.left; x <= lamp.right; x++) {
    const px = (x + 0.5) * aspect;
    const offset = px - lamp.center;
    const coverage = clamp01((half - Math.abs(offset)) / aspect + 0.5);
    if (coverage <= 0) continue;
    const index = y * cols + x;
    const u = Math.max(-1, Math.min(1, offset / half));
    const nz = Math.sqrt(1 - u * u);
    const rx = 2 * nz * u;
    const shine = Math.exp(-(((rx - shineAt) / 0.45) ** 2)) * window;
    const wall = Math.exp(-(((rx - 0.35) / 0.32) ** 2));
    const rim = (1 - nz) ** 3;
    const lit = wall * 0.34 + rim * 0.2;
    const glow = glowFromGlass * (0.4 + 0.5 * nz);
    const level = 0.08 + 0.18 * nz;
    let r = METAL[0] * (120 * level + REFLECTION[0] * shine + light[0] * lit + tint[0] * glow);
    let g = METAL[1] * (120 * level + REFLECTION[1] * shine + light[1] * lit + tint[1] * glow);
    let b = METAL[2] * (138 * level + REFLECTION[2] * shine + light[2] * lit + tint[2] * glow);
    if (coverage < 1) {
      blendEdge(grid, index, r * 0.8, g * 0.8, b * 0.8, coverage);
      continue;
    }
    let glyph;
    let ink;
    if (groove) {
      r *= 0.55;
      g *= 0.55;
      b *= 0.55;
      glyph = DOUBLE_HORIZONTAL;
      ink = 1.8;
    } else {
      const luminance = (r * 0.3 + g * 0.59 + b * 0.11) / 255;
      glyph = pick(METAL_CHARS, clamp01(luminance * 1.1));
      ink = 1.4;
    }
    chars[index] = glyph;
    bg[index] = pack(r * 0.72, g * 0.72, b * 0.72);
    fg[index] = pack(r * ink, g * ink, b * ink);
  }
}

function paintLamp(ctx, scene, state, grid, light, wax, liquid) {
  const { lamp } = scene;
  const windowOn = ctx.params.window ? 1 : 0;
  placeBlobs(lamp, state);
  for (let y = lamp.top; y <= lamp.bottom; y++) {
    const part = lamp.part[y];
    if (part === 2) paintGlassRow(scene, state, grid, y, wax, liquid, windowOn);
    else if (part !== 0) paintMetalRow(scene, grid, y, light, windowOn);
  }
  paintSpecks(scene, state, grid, liquid);
}

function paintSpecks(scene, state, grid, liquid) {
  const { lamp, cols, aspect, field } = scene;
  const specks = state.specks;
  for (let i = 0; i < SPECK_COUNT; i++) {
    const o = i * 4;
    const s = specks[o + 1];
    const py = lamp.baseTop - s * lamp.glassHeight;
    const half = lamp.height * glassHalfWidth(s);
    const px = lamp.center + specks[o] * half * 0.85;
    const x = Math.floor(px / aspect);
    const y = Math.floor(py);
    const index = y * cols + x;
    if (field[index] > THRESHOLD * 0.8) continue;
    const level = 0.9 + 0.8 * Math.exp(-s * 3);
    grid.chars[index] = s < 0.5 ? DEGREE : MIDDLE_DOT;
    grid.fg[index] = pack(liquid[0] * level + 70, liquid[1] * level + 60, liquid[2] * level + 50);
  }
}

export function frame(ctx, state, grid) {
  const params = ctx.params;
  let scene = state.scene;
  if (scene.room.windowOn !== params.window) {
    scene = buildScene(ctx, params.window);
    state.scene = scene;
  }
  advance(state, ctx.dt * params.speed, params.wax | 0);
  state.skyClock += ctx.dt;
  let warmth = 0;
  for (let i = 0; i < state.blobs.length; i++) warmth += state.blobs[i].heat * state.blobs[i].size;
  const glow = 0.9 + 0.1 * clamp01(warmth / Math.max(1, params.wax) - 0.2);
  const light = state.light;
  const wax = channels(params.waxColor);
  const liquid = channels(params.liquidColor);
  lampLight(wax, liquid, glow, light);
  paintRoom(scene, light, grid);
  paintSky(scene, state.skyClock, grid);
  paintLamp(ctx, scene, state, grid, light, wax, liquid);
}
