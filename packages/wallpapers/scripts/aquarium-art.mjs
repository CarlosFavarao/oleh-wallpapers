const TRANSPARENT = -1;
const SPACE = 0x20;
const UPPER_HALF = 0x2580;
const LOWER_HALF = 0x2584;
const WHITE = 0xffffff;

function createCanvas(width, height) {
  return {
    width,
    height,
    pixels: new Int32Array(width * height).fill(TRANSPARENT),
    roles: new Array(width * height).fill(null),
  };
}

function inside(canvas, x, y) {
  return x >= 0 && y >= 0 && x < canvas.width && y < canvas.height;
}

function pixelAt(canvas, x, y) {
  return inside(canvas, x, y) ? (canvas.pixels[y * canvas.width + x] ?? TRANSPARENT) : TRANSPARENT;
}

function paint(canvas, x, y, color, role = null) {
  if (!inside(canvas, x, y)) return;
  canvas.pixels[y * canvas.width + x] = color;
  canvas.roles[y * canvas.width + x] = role;
}

function roleAt(canvas, x, y) {
  return inside(canvas, x, y) ? canvas.roles[y * canvas.width + x] : null;
}

function channels(color) {
  return [(color >> 16) & 255, (color >> 8) & 255, color & 255];
}

function mix(a, b, t) {
  const amount = Math.min(Math.max(t, 0), 1);
  const [ar, ag, ab] = channels(a);
  const [br, bg, bb] = channels(b);
  const blend = (from, to) => Math.round(from + (to - from) * amount);
  return (blend(ar, br) << 16) | (blend(ag, bg) << 8) | blend(ab, bb);
}

function scale(color, factor) {
  const [r, g, b] = channels(color).map((channel) => Math.min(255, Math.round(channel * factor)));
  return (r << 16) | (g << 8) | b;
}

function lift(color, amount) {
  return mix(scale(color, 1.4), WHITE, amount);
}

function smooth(edge0, edge1, x) {
  const t = Math.min(Math.max((x - edge0) / (edge1 - edge0), 0), 1);
  return t * t * (3 - 2 * t);
}

function hash(x, y, seed) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function isFull(canvas, x, row) {
  return (
    pixelAt(canvas, x, row * 2) !== TRANSPARENT && pixelAt(canvas, x, row * 2 + 1) !== TRANSPARENT
  );
}

function columnEdge(canvas, x, fromTop) {
  for (let step = 0; step < canvas.height; step++) {
    const y = fromTop ? step : canvas.height - 1 - step;
    if (pixelAt(canvas, x, y) !== TRANSPARENT) return y;
  }
  return null;
}

function edgeSlope(canvas, x, fromTop) {
  const here = columnEdge(canvas, x, fromTop);
  const before = columnEdge(canvas, x - 1, fromTop) ?? here;
  const after = columnEdge(canvas, x + 1, fromTop) ?? here;
  return (after - before) / 2;
}

function slopeGlyph(slope, flat) {
  if (slope <= -0.5) return "/";
  if (slope >= 0.5) return "\\";
  return flat;
}

function describeCell(canvas, x, row) {
  const top = pixelAt(canvas, x, row * 2);
  const bottom = pixelAt(canvas, x, row * 2 + 1);
  return {
    x,
    row,
    base: mix(top, bottom, 0.5),
    role: roleAt(canvas, x, row * 2) ?? roleAt(canvas, x, row * 2 + 1),
    openAbove: !isFull(canvas, x, row - 1),
    openBelow: !isFull(canvas, x, row + 1),
    openLeft: !isFull(canvas, x - 1, row),
    openRight: !isFull(canvas, x + 1, row),
    slopeTop: edgeSlope(canvas, x, true),
    slopeBottom: edgeSlope(canvas, x, false),
  };
}

function toSprite(name, canvas, glyphFor, silhouette = (color) => color) {
  const width = canvas.width;
  const height = Math.ceil(canvas.height / 2);
  const size = width * height;
  const chars = new Uint32Array(size).fill(SPACE);
  const fg = new Int32Array(size).fill(TRANSPARENT);
  const bg = new Int32Array(size).fill(TRANSPARENT);
  for (let row = 0; row < height; row++) {
    for (let x = 0; x < width; x++) {
      const top = pixelAt(canvas, x, row * 2);
      const bottom = pixelAt(canvas, x, row * 2 + 1);
      const index = row * width + x;
      if (top === TRANSPARENT && bottom === TRANSPARENT) continue;
      if (top === TRANSPARENT || bottom === TRANSPARENT) {
        const fromTop = top === TRANSPARENT;
        const contour = slopeGlyph(edgeSlope(canvas, x, fromTop), null);
        chars[index] = contour?.codePointAt(0) ?? (fromTop ? LOWER_HALF : UPPER_HALF);
        const color = fromTop ? bottom : top;
        fg[index] = contour ? lift(color, 0.25) : silhouette(color);
        continue;
      }
      const cell = describeCell(canvas, x, row);
      const glyph = glyphFor(cell);
      chars[index] = glyph.char.codePointAt(0) ?? SPACE;
      fg[index] = glyph.fg ?? lift(cell.base, 0.15);
      bg[index] = glyph.bg ?? scale(cell.base, 0.55);
    }
  }
  return { name, width, height, chars, fg, bg };
}

function textSprite(name, width, height, placements) {
  const size = width * height;
  const chars = new Uint32Array(size).fill(SPACE);
  const fg = new Int32Array(size).fill(TRANSPARENT);
  const bg = new Int32Array(size).fill(TRANSPARENT);
  for (const { x, row, glyphs } of placements) {
    glyphs.forEach(([char, color], offset) => {
      const index = row * width + x + offset;
      chars[index] = char.codePointAt(0) ?? SPACE;
      fg[index] = color;
    });
  }
  return { name, width, height, chars, fg, bg };
}

function bodyHalfHeight(fish, t) {
  const swell = Math.sin(Math.PI * Math.min(1, t ** fish.fullness)) ** 0.55;
  return fish.bodyHalf * (fish.waist + (1 - fish.waist) * swell);
}

function finExtent(fin, x, half) {
  if (x < fin.from || x > fin.to) return 0;
  const reach =
    x >= fin.peak
      ? (fin.to - x) / (fin.to - fin.peak)
      : ((x - fin.from) / (fin.peak - fin.from)) ** 0.7;
  return half + (fin.tip - half) * reach;
}

function tailSpread(fish, px) {
  const s = (fish.tailBase - px) / (fish.tailBase - fish.tailEnd);
  const root = fish.bodyHalf * fish.waist;
  return { s, spread: root + Math.min(Math.max(s, 0), 1) * (fish.tailHalf - root) };
}

function fishPart(fish, px, py) {
  const dy = py - fish.midY;
  const distance = Math.abs(dy);
  const onBody = px >= fish.tailBase && px <= fish.nose;
  const t = (px - fish.tailBase) / (fish.nose - fish.tailBase);
  let half = fish.bodyHalf * fish.waist;
  if (onBody) {
    half = bodyHalfHeight(fish, t);
    if (distance <= half) return { kind: "body", t, v: (dy + half) / (2 * half) };
  } else if (px < fish.tailBase && px >= fish.tailEnd) {
    const { s, spread } = tailSpread(fish, px);
    const notch = s > 0.5 ? ((s - 0.5) / 0.5) * fish.tailHalf * fish.notch : 0;
    if (distance <= spread && distance >= notch)
      return { kind: "tail", t: s, v: distance / spread };
    half = spread;
  }
  for (const fin of fish.fins) {
    const reach = fin.side === "top" ? -dy : dy;
    if (reach > half && reach <= finExtent(fin, px, half))
      return { kind: "fin", side: fin.side, t, v: reach - half };
  }
  return null;
}

function drawFish(fish) {
  const canvas = createCanvas(fish.width, fish.height);
  for (let y = 0; y < fish.height; y++) {
    for (let x = 0; x < fish.width; x++) {
      const part = fishPart(fish, x + 0.5, y + 0.5);
      if (!part) continue;
      const patterned = fish.pattern(part);
      if (patterned !== null) {
        paint(canvas, x, y, patterned, part);
        continue;
      }
      if (part.kind === "body") {
        const base = mix(fish.colors.back, fish.colors.belly, smooth(0.15, 0.95, part.v));
        const shine = part.v > 0.18 && part.v < 0.34 && part.t > 0.4 ? 0.22 : 0;
        paint(canvas, x, y, mix(base, WHITE, shine), part);
      } else {
        paint(canvas, x, y, fish.colors.fin, part);
      }
    }
  }
  return canvas;
}

function scaleGlyph(cell, v) {
  if (v > 0.72) return "~";
  if (v > 0.5) return cell.x % 3 === 0 ? "=" : "-";
  return "(";
}

function edgeGlyph(cell, char) {
  return { char, fg: lift(cell.base, 0.35), bg: scale(cell.base, 0.45) };
}

function finGlyph(cell, part) {
  if ((cell.x + cell.row) % 2 === 1) return " ";
  return part.side === "top" ? "\\" : "/";
}

function fishGlyph(fish) {
  return (cell) => {
    if (cell.x === fish.eye.x && cell.row === fish.eye.row) {
      return { char: "o", fg: 0xf4f8ff, bg: 0x0b0d12 };
    }
    const part = cell.role;
    if (cell.openAbove) return edgeGlyph(cell, slopeGlyph(cell.slopeTop, "-"));
    if (cell.openBelow) return edgeGlyph(cell, slopeGlyph(cell.slopeBottom, "_"));
    if (part.kind === "tail") return { char: ">" };
    if (part.kind === "fin") return { char: finGlyph(cell, part) };
    if (cell.openRight) return edgeGlyph(cell, ")");
    return { char: scaleGlyph(cell, part.v) };
  };
}

function drawFishSprite(name, fish) {
  return toSprite(name, drawFish(fish), fishGlyph(fish), (color) =>
    mix(color, fish.colors.outline, 0.35),
  );
}

function band(t, from, to) {
  return t >= from && t <= to;
}

const EMBER = {
  width: 28,
  height: 18,
  nose: 27,
  tailBase: 7,
  tailEnd: 1,
  midY: 9,
  bodyHalf: 6,
  tailHalf: 5,
  waist: 0.38,
  fullness: 1.2,
  notch: 0,
  fins: [
    { side: "top", from: 10, peak: 15, to: 22, tip: 8.6 },
    { side: "bottom", from: 11, peak: 14, to: 19, tip: 8.2 },
  ],
  colors: { back: 0xe2520e, belly: 0xffa64a, fin: 0xff8a2a, outline: 0x2a0d04 },
  eye: { x: 23, row: 3 },
  pattern(part) {
    const white = 0xf6f1e8;
    const edge = 0x1a0c07;
    if (part.kind === "tail") return part.t > 0.75 ? edge : null;
    if (part.kind === "fin") return part.v > 1.6 ? edge : null;
    for (const [from, to] of [
      [0.1, 0.2],
      [0.46, 0.58],
      [0.76, 0.84],
    ]) {
      if (band(part.t, from - 0.035, from) || band(part.t, to, to + 0.035)) return edge;
      if (band(part.t, from, to)) return mix(white, 0xc9d6e6, smooth(0.5, 1, part.v));
    }
    return null;
  },
};

const AZURE = {
  width: 34,
  height: 20,
  nose: 33,
  tailBase: 9,
  tailEnd: 1,
  midY: 10,
  bodyHalf: 7,
  tailHalf: 6,
  waist: 0.3,
  fullness: 1.1,
  notch: 0.45,
  fins: [
    { side: "top", from: 11, peak: 15, to: 30, tip: 9.4 },
    { side: "bottom", from: 11, peak: 14, to: 26, tip: 9.2 },
  ],
  colors: { back: 0x1946c8, belly: 0x76b4ff, fin: 0x173a9e, outline: 0x050c2a },
  eye: { x: 28, row: 3 },
  pattern(part) {
    if (part.kind === "tail") return mix(0xffd84a, 0xf2a516, part.t);
    if (part.kind === "fin") return part.v > 1.4 ? 0x0a1440 : null;
    const swoosh = 0.28 + 0.34 * (1 - part.t) ** 1.4;
    if (part.t > 0.12 && part.t < 0.86 && Math.abs(part.v - swoosh) < 0.12) return 0x0b1a52;
    return null;
  },
};

const ANGEL = {
  width: 34,
  height: 46,
  nose: 30,
  tailBase: 11,
  tailEnd: 3,
  midY: 23,
  bodyHalf: 9,
  tailHalf: 6,
  waist: 0.35,
  fullness: 0.9,
  notch: 0.25,
  fins: [
    { side: "top", from: 4, peak: 7, to: 27, tip: 22 },
    { side: "bottom", from: 5, peak: 8, to: 25, tip: 20 },
  ],
  colors: { back: 0x8c97a8, belly: 0xd3d9e2, fin: 0x6d7b92, outline: 0x1d2230 },
  eye: { x: 25, row: 10 },
  pattern(part) {
    const stripe = 0x161922;
    if (part.kind === "tail") return part.t > 0.35 && part.t < 0.5 ? stripe : 0x8794aa;
    const t = part.t;
    if (band(t, 0.26, 0.36) || band(t, 0.58, 0.65) || band(t, 0.85, 0.89)) return stripe;
    if (part.kind === "body" && part.v < 0.4 && t > 0.68) {
      return mix(0xe8b84e, 0xf3f0e6, part.v * 2);
    }
    return null;
  },
};

const TETRA = [
  [">", 0x8fa6ad],
  ["<", 0x35e6ff],
  ["(", 0x35e6ff],
  ["(", 0xe8323c],
  ["°", 0xf4f8ff],
  [">", 0x35e6ff],
];

const SCHOOL_WIDTH = 64;
const SCHOOL_HEIGHT = 12;
const SCHOOL = [
  [
    [44, 1],
    [18, 4],
    [50, 7],
  ],
  [
    [30, 2],
    [4, 6],
    [38, 9],
  ],
  [
    [52, 4],
    [24, 7],
    [12, 1],
  ],
];

function drawSchoolPart(name, placements) {
  return textSprite(
    name,
    SCHOOL_WIDTH,
    SCHOOL_HEIGHT,
    placements.map(([x, row]) => ({ x, row, glyphs: TETRA })),
  );
}

const KELP_WIDTH = 15;
const KELP_SEGMENT = 16;
const KELP_SEGMENTS = 5;
const KELP_BLADES = [
  { root: 7.5, sway: 2.6, frequency: 0.075, phase: 0, length: 79, width: 3.8 },
  { root: 4.5, sway: 2.2, frequency: 0.09, phase: 2.4, length: 56, width: 3.2 },
  { root: 10.5, sway: 2, frequency: 0.085, phase: 4.4, length: 66, width: 3.2 },
];

function drawKelp() {
  const height = KELP_SEGMENT * KELP_SEGMENTS;
  const canvas = createCanvas(KELP_WIDTH, height);
  for (const blade of KELP_BLADES) {
    for (let rise = 0; rise < blade.length; rise++) {
      const y = height - 1 - rise;
      const along = rise / blade.length;
      const center =
        blade.root + blade.sway * Math.sin(rise * blade.frequency + blade.phase) * along;
      const ruffle = 0.45 * Math.sin(rise * 0.9 + blade.phase) * (1 - along);
      const half = (blade.width * (1 - along ** 3)) / 2 + 0.35 + ruffle;
      for (let x = 0; x < KELP_WIDTH; x++) {
        const offset = x + 0.5 - center;
        if (Math.abs(offset) > half) continue;
        const base = mix(0x174d24, 0x58b848, along ** 0.8);
        const lit = offset < -half * 0.2 ? mix(base, 0xb5ef8a, 0.35) : base;
        const shaded = offset > half * 0.45 ? mix(lit, 0x0a2410, 0.35) : lit;
        paint(canvas, x, y, shaded, { kind: "blade" });
      }
      if (rise % 13 === 7 && along < 0.85) {
        const side = rise % 2 === 0 ? 1.5 : -1.5;
        paint(canvas, Math.round(center + side), y, 0xc4cf52, { kind: "bladder" });
      }
    }
  }
  for (let x = 2; x < KELP_WIDTH - 2; x++) {
    if (hash(x, 0, 5) < 0.7) paint(canvas, x, height - 1, 0x3a2a16, { kind: "root" });
  }
  return canvas;
}

function kelpGlyph(cell) {
  if (cell.role.kind === "bladder") return { char: "o", fg: 0xe4ee7a };
  const curl = Math.floor(cell.row / 2) % 3 === 0;
  if (curl && cell.openLeft && !cell.openRight) return { char: "{" };
  if (curl && cell.openRight && !cell.openLeft) return { char: "}" };
  return { char: "|" };
}

function sliceSegments(canvas, segment) {
  const count = canvas.height / segment;
  return Array.from({ length: count }, (_, index) => {
    const slice = createCanvas(canvas.width, segment);
    const top = canvas.height - (index + 1) * segment;
    for (let y = 0; y < segment; y++) {
      for (let x = 0; x < canvas.width; x++) {
        paint(slice, x, y, pixelAt(canvas, x, top + y), roleAt(canvas, x, top + y));
      }
    }
    return slice;
  });
}

function drawRock({ width, height, seed, dark, light, moss }) {
  const canvas = createCanvas(width, height);
  const center = width / 2;
  for (let x = 0; x < width; x++) {
    const across = (x + 0.5 - center) / center;
    const bumps = 0.06 * Math.sin(x * 0.35 + seed) + 0.03 * Math.sin(x * 0.8 + seed * 2);
    const top = height * (1 - Math.sqrt(Math.max(0, 1 - across ** 2)) * (0.92 + bumps));
    for (let y = Math.max(0, Math.ceil(top)); y < height; y++) {
      const depth = (y - top) / Math.max(1, height - top);
      const facing = 0.55 - across * 0.35 - depth * 0.5;
      const grain = hash(x, y, seed) * 0.1 - 0.05;
      const color = mix(dark, light, facing + grain);
      const mossy = depth < 0.18 && hash(x, y, seed + 3) < 0.55;
      paint(canvas, x, y, mossy ? mix(color, moss, 0.6) : color, {
        across,
        facing,
        mossy,
        seed,
      });
    }
  }
  return canvas;
}

function rockGlyph(cell) {
  return { char: rockChar(cell), fg: lift(cell.base, 0.3), bg: scale(cell.base, 0.85) };
}

function rockChar(cell) {
  const { across, facing, mossy, seed } = cell.role;
  if (cell.openAbove) return slopeGlyph(cell.slopeTop, "^");
  if (mossy) return hash(cell.x, cell.row, seed) < 0.5 ? '"' : ",";
  const roll = hash(cell.x, cell.row, seed + 17);
  if (roll > 0.9) return across < 0 ? "/" : "\\";
  if (facing > 0.5) return roll < 0.55 ? ":" : ".";
  if (facing > 0.2) return roll < 0.2 ? ";" : roll < 0.6 ? "." : " ";
  return roll < 0.3 ? "." : " ";
}

function drawRockSprite(name, rock) {
  return toSprite(name, drawRock(rock), rockGlyph, (color) => mix(color, 0x0c0d10, 0.3));
}

function drawCoral() {
  const width = 30;
  const height = 28;
  const canvas = createCanvas(width, height);
  const branches = [];
  const grow = (x, y, angle, length, thickness, depth) => {
    branches.push({ x, y, angle, length, thickness, depth });
    if (depth >= 3) return;
    const endX = x + Math.cos(angle) * length;
    const endY = y - Math.sin(angle) * length;
    grow(endX, endY, angle + 0.45, length * 0.7, Math.max(1, thickness - 0.6), depth + 1);
    grow(endX, endY, angle - 0.5, length * 0.66, Math.max(1, thickness - 0.6), depth + 1);
  };
  grow(15, 27, Math.PI / 2, 8, 3, 0);
  grow(13, 27, Math.PI * 0.72, 6, 2.4, 1);
  grow(17, 27, Math.PI * 0.28, 6, 2.4, 1);
  for (const branch of branches) {
    const steps = Math.ceil(branch.length * 2);
    for (let step = 0; step <= steps; step++) {
      const along = step / steps;
      const cx = branch.x + Math.cos(branch.angle) * branch.length * along;
      const cy = branch.y - Math.sin(branch.angle) * branch.length * along;
      const radius = branch.thickness / 2;
      for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) {
        for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
          if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 > radius ** 2 + 0.25) continue;
          const tip = (branch.depth + along) / 4;
          paint(canvas, x, y, mix(0xc2304f, 0xff9aa8, tip + hash(x, y, 4) * 0.15), {
            kind: "branch",
            angle: branch.angle,
          });
        }
      }
    }
  }
  for (const branch of branches.filter((candidate) => candidate.depth === 3)) {
    const tipX = Math.round(branch.x + Math.cos(branch.angle) * branch.length);
    const tipY = Math.round(branch.y - Math.sin(branch.angle) * branch.length);
    paint(canvas, tipX, tipY, 0xffe3e8, { kind: "tip" });
  }
  return canvas;
}

function coralGlyph(cell) {
  if (cell.role.kind === "tip") return { char: "o", fg: 0xffe3e8 };
  const lean = cell.role.angle - Math.PI / 2;
  if (lean > 0.35) return { char: "\\" };
  if (lean < -0.35) return { char: "/" };
  return { char: hash(cell.x, cell.row, 8) < 0.3 ? ":" : "|" };
}

export function drawAquariumSprites() {
  const kelp = sliceSegments(drawKelp(), KELP_SEGMENT);
  return [
    drawFishSprite("ember", EMBER),
    drawFishSprite("azure", AZURE),
    drawFishSprite("angel", ANGEL),
    ...SCHOOL.map((placements, index) => drawSchoolPart(`school-${index + 1}`, placements)),
    ...kelp.map((segment, index) => toSprite(`kelp-${index + 1}`, segment, kelpGlyph)),
    drawRockSprite("rock-large", {
      width: 46,
      height: 22,
      seed: 3,
      dark: 0x1c2430,
      light: 0x8792a0,
      moss: 0x3f7a3a,
    }),
    drawRockSprite("rock-small", {
      width: 24,
      height: 12,
      seed: 11,
      dark: 0x262019,
      light: 0x9a8a72,
      moss: 0x5a7a34,
    }),
    drawRockSprite("rock-flat", {
      width: 34,
      height: 10,
      seed: 7,
      dark: 0x1e2228,
      light: 0x77808c,
      moss: 0x3f7a3a,
    }),
    toSprite("coral", drawCoral(), coralGlyph, (color) => mix(color, 0x3a0814, 0.3)),
  ];
}
