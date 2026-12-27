const BRAILLE = 0x2800;
const DOT_BITS = [0x01, 0x08, 0x02, 0x10, 0x04, 0x20, 0x40, 0x80];

const WAVES = [
  { length: 0.9, angle: 0.3, drift: 0.041, turn: 0.011 },
  { length: 0.72, angle: 1.9, drift: -0.037, turn: -0.008 },
  { length: 0.61, angle: 2.8, drift: 0.032, turn: 0.013 },
  { length: 0.53, angle: 4.4, drift: -0.045, turn: 0.006 },
  { length: 0.47, angle: 5.5, drift: 0.036, turn: -0.012 },
];
const STRIDE = WAVES.length * 2;
const SWIRL = 0.45;
const BACKGROUND = 0x03060d;
const LINE_SPACING = 11;
const LINE_HALF_WIDTH = 0.55;
const COMET_LENGTH = 0.9;
const COMET_SPEED = 0.16;
const HEAD = 0.7;
const SPEED_LEVELS = 16;
const GLOW_LEVELS = 32;
const GUIDE_GLOW = 0.26;
const STEEP = 0.4;
const STEEP_FADE = 0.4;

const PALETTES = {
  tide: ["#1a3f8f", "#1a62c4", "#1d8fd6", "#3fd0e8", "#b4f4ff"],
  ember: ["#4a0c1c", "#8f1d2c", "#d64a2a", "#ff9a3c", "#ffe2a8"],
  moss: ["#0b3b3a", "#11695a", "#2aa36a", "#8fd85a", "#e8ffb0"],
  orchid: ["#2a0f5c", "#5a1f9e", "#a03ad0", "#f06fc8", "#ffd2f0"],
  mono: ["#2a2f3a", "#4e5664", "#7d8796", "#b6bfcc", "#f2f5f8"],
};

const GLYPHS = Array.from({ length: 256 }, (_, bits) => String.fromCharCode(BRAILLE + bits));

function toLinear(channel) {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function toByte(linear) {
  const c = linear <= 0.0031308 ? linear * 12.92 : 1.055 * linear ** (1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(c * 255)));
}

function parseColor(value) {
  return [toLinear(value >> 16), toLinear((value >> 8) & 255), toLinear(value & 255)];
}

const PALETTE_STOPS = Object.fromEntries(
  Object.entries(PALETTES).map(([name, stops]) => [
    name,
    stops.map((hex) => parseColor(Number.parseInt(hex.slice(1), 16))),
  ]),
);

function gradient(stops, position) {
  const spans = stops.length - 1;
  const at = Math.max(0, Math.min(1, position)) * spans;
  const span = Math.min(spans - 1, Math.floor(at));
  const mix = at - span;
  const from = stops[span];
  const to = stops[span + 1];
  return [0, 1, 2].map((channel) => from[channel] + (to[channel] - from[channel]) * mix);
}

function paint(lut, stops) {
  const base = parseColor(BACKGROUND);
  for (let speed = 0; speed < SPEED_LEVELS; speed++) {
    const color = gradient(stops, speed / (SPEED_LEVELS - 1));
    for (let level = 0; level < GLOW_LEVELS; level++) {
      const glow = level / (GLOW_LEVELS - 1);
      const white = Math.max(0, (glow - HEAD) / (1 - HEAD)) * 0.6;
      const channel = (c) =>
        toByte(base[c] + (color[c] - base[c]) * glow + (1 - color[c]) * white * glow);
      lut[speed * GLOW_LEVELS + level] = (channel(0) << 16) | (channel(1) << 8) | channel(2);
    }
  }
}

function hash(n) {
  let h = Math.imul(n | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca77);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

function createState(ctx) {
  return {
    columns: new Float64Array((ctx.cols + 1) * STRIDE),
    lines: new Float64Array((ctx.rows + 1) * STRIDE),
    field: new Float64Array((ctx.cols + 1) * (ctx.rows + 1)),
    colors: new Uint32Array(SPEED_LEVELS * GLOW_LEVELS),
    clock: 0,
    drift: 0,
    palette: "",
    out: { char: GLYPHS[0], fg: BACKGROUND, bg: BACKGROUND },
  };
}

export function setup(ctx) {
  return createState(ctx);
}

export function resize(ctx, state) {
  const next = createState(ctx);
  next.clock = state.clock;
  next.drift = state.drift;
  return next;
}

function fillField(ctx, state) {
  const { cols, rows, aspect, params } = ctx;
  const { columns, lines, field } = state;
  const cellWidth = aspect / rows;
  const cellHeight = 1 / rows;
  const lineCount = (rows * 4) / (LINE_SPACING / params.density);
  const swirl = SWIRL * params.turbulence;

  for (let w = 0; w < WAVES.length; w++) {
    const wave = WAVES[w];
    const number = (Math.PI * 2) / wave.length;
    const angle = wave.angle + wave.turn * state.drift;
    const amplitude = (swirl / number) * lineCount;
    const kx = number * Math.cos(angle) * cellWidth;
    const ky = number * Math.sin(angle) * cellHeight;
    const shift = wave.drift * state.drift * Math.PI * 2;
    for (let x = 0, at = w * 2; x <= cols; x++, at += STRIDE) {
      columns[at] = Math.sin(kx * x + shift) * amplitude;
      columns[at + 1] = Math.cos(kx * x + shift) * amplitude;
    }
    for (let y = 0, at = w * 2; y <= rows; y++, at += STRIDE) {
      lines[at] = Math.cos(ky * y);
      lines[at + 1] = Math.sin(ky * y);
    }
  }

  let index = 0;
  for (let y = 0, l = 0; y <= rows; y++, l += STRIDE) {
    const base = y * cellHeight * lineCount;
    for (let x = 0, c = 0; x <= cols; x++, c += STRIDE) {
      let value = base;
      for (let k = 0; k < STRIDE; k++) value += columns[c + k] * lines[l + k];
      field[index++] = value;
    }
  }
}

function prepareFrame(ctx, state) {
  const { params } = ctx;
  if (params.palette !== state.palette) {
    paint(state.colors, PALETTE_STOPS[params.palette]);
    state.palette = params.palette;
  }
  state.clock += ctx.dt * params.speed;
  state.drift += ctx.dt * params.drift;
  fillField(ctx, state);
}

export function main(cell, ctx, state) {
  if (cell.index === 0) prepareFrame(ctx, state);
  const { field } = state;
  const stride = ctx.cols + 1;
  const corner = cell.y * stride + cell.x;
  const topLeft = field[corner];
  const topRight = field[corner + 1];
  const bottomLeft = field[corner + stride];
  const bottomRight = field[corner + stride + 1];
  const acrossX = (topRight - topLeft + bottomRight - bottomLeft) * 0.25;
  const acrossY = (bottomLeft - topLeft + bottomRight - topRight) * 0.125;
  const slope = Math.sqrt(acrossX * acrossX + acrossY * acrossY);
  const reach = LINE_HALF_WIDTH * slope;
  const out = state.out;
  const lowest = Math.min(topLeft, topRight, bottomLeft, bottomRight) - reach;
  const highest = Math.max(topLeft, topRight, bottomLeft, bottomRight) + reach;
  if (Math.floor(highest) < Math.ceil(lowest)) {
    out.char = GLYPHS[0];
    out.fg = BACKGROUND;
    return out;
  }
  const dotWidth = (ctx.aspect * 0.5) / ctx.rows;
  const travel = state.clock * COMET_SPEED;
  const tail = ctx.params.trail;
  const level = Math.abs(acrossY) / (slope || 1);
  const visible = Math.max(0, Math.min(1, (level - STEEP) / STEEP_FADE));
  const leftStep = (bottomLeft - topLeft) * 0.25;
  const rightStep = (bottomRight - topRight) * 0.25;
  let left = topLeft + leftStep * 0.5;
  let right = topRight + rightStep * 0.5;
  let bits = 0;
  let brightest = GUIDE_GLOW;
  let seededLine = Number.NaN;
  let seed = 0;

  for (let row = 0; row < 4; row++) {
    const span = right - left;
    for (let column = 0; column < 2; column++) {
      const value = left + span * (column * 0.5 + 0.25);
      const line = Math.round(value);
      if (Math.abs(value - line) > reach) continue;
      if (line !== seededLine) {
        seed = hash(line);
        seededLine = line;
      }
      const pace = 0.7 + seed * 0.6;
      const along = (cell.x * 2 + column + 0.5) * dotWidth;
      const phase = (along - travel * pace) / COMET_LENGTH + seed * 7.31;
      const age = 1 - (phase - Math.floor(phase));
      const glow = age < tail ? (1 - age / tail) * visible : 0;
      bits |= DOT_BITS[row * 2 + column];
      brightest = Math.max(brightest, glow);
    }
    left += leftStep;
    right += rightStep;
  }

  out.char = GLYPHS[bits];
  const pull = (slope * LINE_SPACING) / ctx.params.density;
  const speed = Math.min(SPEED_LEVELS - 1, Math.max(0, (pull - 0.4) * 9) | 0);
  out.fg = state.colors[speed * GLOW_LEVELS + ((brightest * (GLOW_LEVELS - 1)) | 0)];
  return out;
}
