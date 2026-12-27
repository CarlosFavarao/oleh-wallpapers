const BRAILLE = 0x2800;
const DOT_BITS = [0x01, 0x08, 0x02, 0x10, 0x04, 0x20, 0x40, 0x80];

const LUT_SIZE = 1024;
const LUT_MASK = LUT_SIZE - 1;
const SHADES = 256;

const WAVES = [
  { length: 1.6, angle: 0.4, turn: 0.021, drift: 0.05 },
  { length: 0.95, angle: 2.3, turn: -0.017, drift: -0.11 },
  { length: 0.75, angle: 4.1, turn: 0.013, drift: 0.08 },
];
const RINGS = [
  { length: 0.42, drift: 0.16, x: [0.62, 0.3, 0.071, 0], y: [0.48, 0.28, 0.053, 1.3] },
  { length: 0.55, drift: -0.12, x: [0.3, 0.24, 0.047, 2.1], y: [0.55, 0.3, 0.083, 0.4] },
];
const STRIDE = WAVES.length * 2 + RINGS.length;
const FOLD = 0.85;
const FOLD_DRIFT = 0.04;
const MAX_INK = 0.85;
const RIDGE = 2.2;
const RIDGE_WEIGHT = 0.5;
const BACKDROP_REACH = 0.55;

const PALETTES = {
  dusk: ["#120926", "#2f1157", "#6a1c79", "#b52f74", "#ec5f5c", "#ffa66b", "#ffe6b0"],
  ember: ["#160503", "#430c05", "#861b07", "#cf410b", "#ff841c", "#ffcc5c", "#fff3d1"],
  lagoon: ["#03111f", "#062f52", "#0a5a85", "#1291b0", "#36c9c8", "#93efdc", "#ecfff8"],
  aurora: ["#060a1c", "#16174f", "#2c3c8c", "#1d8a8c", "#38cf8b", "#b2f07a", "#f4ffd6"],
  mono: ["#0b0c10", "#1f2229", "#3b404b", "#5f6674", "#8d95a3", "#c3c9d3", "#f3f5f8"],
};

function bayer(x, y) {
  let value = 0;
  for (let bit = 0; bit < 3; bit++) {
    const yBit = (y >> bit) & 1;
    value = (value << 2) | ((((x >> bit) & 1) ^ yBit) << 1) | yBit;
  }
  return value;
}

const THRESHOLDS = Float64Array.from({ length: 64 }, (_, i) => (bayer(i & 7, i >> 3) + 0.5) / 64);
const GLYPHS = Array.from({ length: 256 }, (_, bits) => String.fromCharCode(BRAILLE + bits));
const SINE = Float64Array.from({ length: LUT_SIZE }, (_, i) =>
  Math.sin((i / LUT_SIZE) * Math.PI * 2),
);

function toLinear(channel) {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function toByte(linear) {
  const c = linear <= 0.0031308 ? linear * 12.92 : 1.055 * linear ** (1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(c * 255)));
}

function parseStops(stops) {
  return stops.map((hex) => {
    const value = Number.parseInt(hex.slice(1), 16);
    return [toLinear(value >> 16), toLinear((value >> 8) & 255), toLinear(value & 255)];
  });
}

const PALETTE_STOPS = Object.fromEntries(
  Object.entries(PALETTES).map(([name, stops]) => [name, parseStops(stops)]),
);

function paint(lut, stops, gain) {
  const spans = stops.length - 1;
  for (let shade = 0; shade < SHADES; shade++) {
    const position = (shade / (SHADES - 1)) * spans;
    const span = Math.min(spans - 1, Math.floor(position));
    const mix = position - span;
    const from = stops[span];
    const to = stops[span + 1];
    lut[shade] =
      (toByte((from[0] + (to[0] - from[0]) * mix) * gain) << 16) |
      (toByte((from[1] + (to[1] - from[1]) * mix) * gain) << 8) |
      toByte((from[2] + (to[2] - from[2]) * mix) * gain);
  }
}

function shapeInk(lut, contrast) {
  const gain = contrast * 1.2;
  for (let i = 0; i < LUT_SIZE; i++) {
    const wave = Math.cos((i / LUT_SIZE) * Math.PI * 2);
    lut[i] = (0.5 + (0.5 * Math.tanh(wave * gain)) / Math.tanh(gain)) ** RIDGE;
  }
}

function createState(ctx) {
  const corners = (ctx.cols + 1) * (ctx.rows + 1);
  return {
    columns: new Float64Array((ctx.cols + 1) * STRIDE),
    lines: new Float64Array((ctx.rows + 1) * STRIDE),
    field: new Float64Array(corners),
    hue: new Float64Array(corners),
    ink: new Float64Array(LUT_SIZE),
    foreground: new Uint32Array(SHADES),
    background: new Uint32Array(SHADES),
    clock: 0,
    palette: "",
    backdrop: -1,
    contrast: -1,
    out: { char: GLYPHS[0], fg: 0, bg: 0 },
  };
}

export function setup(ctx) {
  return createState(ctx);
}

export function resize(ctx, state) {
  const next = createState(ctx);
  next.clock = state.clock;
  return next;
}

function orbit([center, reach, rate, phase], clock) {
  return center + reach * Math.sin(clock * rate * Math.PI * 2 + phase);
}

function refreshColors(params, state) {
  if (params.palette !== state.palette || params.backdrop !== state.backdrop) {
    const stops = PALETTE_STOPS[params.palette];
    paint(state.foreground, stops, 1);
    paint(state.background, stops, params.backdrop * 0.5);
    state.palette = params.palette;
    state.backdrop = params.backdrop;
  }
  if (params.contrast !== state.contrast) {
    shapeInk(state.ink, params.contrast);
    state.contrast = params.contrast;
  }
}

function fillTables(ctx, state, clock) {
  const { cols, rows, aspect } = ctx;
  const zoom = 1 / ctx.params.scale;
  const cellWidth = aspect / rows;
  const cellHeight = 1 / rows;
  const width = cols * cellWidth;
  const { columns, lines } = state;

  for (let w = 0; w < WAVES.length; w++) {
    const wave = WAVES[w];
    const number = ((Math.PI * 2) / wave.length) * zoom;
    const angle = wave.angle + wave.turn * clock;
    const kx = number * Math.cos(angle) * cellWidth;
    const ky = number * Math.sin(angle) * cellHeight;
    const shift = wave.drift * clock * Math.PI * 2;
    for (let x = 0, at = w * 2; x <= cols; x++, at += STRIDE) {
      columns[at] = Math.sin(kx * x + shift);
      columns[at + 1] = Math.cos(kx * x + shift);
    }
    for (let y = 0, at = w * 2; y <= rows; y++, at += STRIDE) {
      lines[at] = Math.cos(ky * y);
      lines[at + 1] = Math.sin(ky * y);
    }
  }

  for (let r = 0; r < RINGS.length; r++) {
    const ring = RINGS[r];
    const centerX = orbit(ring.x, clock) * width;
    const centerY = orbit(ring.y, clock);
    const slot = WAVES.length * 2 + r;
    const reach = zoom / ring.length;
    for (let x = 0, at = slot; x <= cols; x++, at += STRIDE) {
      const dx = (x * cellWidth - centerX) * reach;
      columns[at] = dx * dx;
    }
    for (let y = 0, at = slot; y <= rows; y++, at += STRIDE) {
      const dy = (y * cellHeight - centerY) * reach;
      lines[at] = dy * dy;
    }
  }
}

function fillField(ctx, state, clock) {
  const { cols, rows } = ctx;
  const { columns, lines, field, hue } = state;
  const ringShift0 = -RINGS[0].drift * clock * LUT_SIZE;
  const ringShift1 = -RINGS[1].drift * clock * LUT_SIZE;
  const foldScale = FOLD * 0.5 * LUT_SIZE;
  const foldShift = FOLD_DRIFT * clock * LUT_SIZE;
  let index = 0;
  for (let y = 0, l = 0; y <= rows; y++, l += STRIDE) {
    for (let x = 0, c = 0; x <= cols; x++, c += STRIDE) {
      const sweep = columns[c] * lines[l] + columns[c + 1] * lines[l + 1];
      const value =
        sweep +
        columns[c + 2] * lines[l + 2] +
        columns[c + 3] * lines[l + 3] +
        columns[c + 4] * lines[l + 4] +
        columns[c + 5] * lines[l + 5] +
        SINE[((Math.sqrt(columns[c + 6] + lines[l + 6]) * LUT_SIZE + ringShift0) | 0) & LUT_MASK] +
        SINE[((Math.sqrt(columns[c + 7] + lines[l + 7]) * LUT_SIZE + ringShift1) | 0) & LUT_MASK];
      hue[index] = 0.5 + 0.5 * sweep;
      field[index++] = value * foldScale + foldShift;
    }
  }
}

function prepareFrame(ctx, state) {
  refreshColors(ctx.params, state);
  state.clock += ctx.dt * ctx.params.speed;
  fillTables(ctx, state, state.clock);
  fillField(ctx, state, state.clock);
}

export function main(cell, ctx, state) {
  if (cell.index === 0) prepareFrame(ctx, state);
  const { field, hue, ink } = state;
  const stride = ctx.cols + 1;
  const corner = cell.y * stride + cell.x;
  const topLeft = field[corner];
  const topRight = field[corner + 1];
  const leftStep = (field[corner + stride] - topLeft) * 0.25;
  const rightStep = (field[corner + stride + 1] - topRight) * 0.25;
  let left = topLeft + leftStep * 0.5;
  let right = topRight + rightStep * 0.5;
  const ditherRow = (cell.y & 1) * 32;
  const ditherColumn = (cell.x & 3) * 2;
  let bits = 0;
  let total = 0;

  for (let row = 0; row < 4; row++) {
    const span = right - left;
    const inner = ink[((left + span * 0.25) | 0) & LUT_MASK];
    const outer = ink[((left + span * 0.75) | 0) & LUT_MASK];
    const threshold = ditherRow + row * 8 + ditherColumn;
    if (inner * MAX_INK > THRESHOLDS[threshold]) bits |= DOT_BITS[row * 2];
    if (outer * MAX_INK > THRESHOLDS[threshold + 1]) bits |= DOT_BITS[row * 2 + 1];
    total += inner + outer;
    left += leftStep;
    right += rightStep;
  }

  const shift =
    (hue[corner] + hue[corner + 1] + hue[corner + stride] + hue[corner + stride + 1]) * 0.25;
  const tone = total * (RIDGE_WEIGHT / 8) + shift * (1 - RIDGE_WEIGHT);
  const out = state.out;
  out.char = GLYPHS[bits];
  out.fg = state.foreground[(tone * (SHADES - 1)) | 0];
  out.bg = state.background[(shift * BACKDROP_REACH * (SHADES - 1)) | 0];
  return out;
}
