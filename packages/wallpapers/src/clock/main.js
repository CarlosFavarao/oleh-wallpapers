const BACKGROUND = 0x05070a;
const DOT_CHARS = [0x2e, 0x2e, 0x2b];
const GHOST_CHAR = 0xb7;
const RAMP = Uint32Array.from(Array.from(".:-=+*#%@", (char) => char.codePointAt(0)));

const MIN_HEIGHT = 5;
const MAX_HEIGHT = 140;
const HEIGHT_SHARE = 0.55;
const WIDTH_SHARE = 0.8;
const MIN_WIDTH_FLOOR = 18;
const WIDTH_RATIO = 0.55;

const DOT_SPACING_X = 4;
const DOT_SPACING_Y = 2;
const BREATH_PERIOD = 6;
const RIPPLE_WAVELENGTH = 14;

const CHANGE_SECONDS = 0.45;
const FLASH_STRENGTH = 0.4;
const GHOST_COLOR_LEVEL = 0.3;
const CORE_BASE = 0.86;
const EDGE_FLOOR = 0.5;
const SHEEN_SPEED = 1.1;
const SHEEN_SLANT = 0.11;

const TOP = 0;
const UPPER_RIGHT = 1;
const LOWER_RIGHT = 2;
const BOTTOM = 3;
const LOWER_LEFT = 4;
const UPPER_LEFT = 5;
const MIDDLE = 6;

const DIGIT_SEGMENTS = [
  [TOP, UPPER_RIGHT, LOWER_RIGHT, BOTTOM, LOWER_LEFT, UPPER_LEFT],
  [UPPER_RIGHT, LOWER_RIGHT],
  [TOP, UPPER_RIGHT, MIDDLE, LOWER_LEFT, BOTTOM],
  [TOP, UPPER_RIGHT, MIDDLE, LOWER_RIGHT, BOTTOM],
  [UPPER_LEFT, MIDDLE, UPPER_RIGHT, LOWER_RIGHT],
  [TOP, UPPER_LEFT, MIDDLE, LOWER_RIGHT, BOTTOM],
  [TOP, UPPER_LEFT, MIDDLE, LOWER_LEFT, LOWER_RIGHT, BOTTOM],
  [TOP, UPPER_RIGHT, LOWER_RIGHT],
  [TOP, UPPER_RIGHT, LOWER_RIGHT, BOTTOM, LOWER_LEFT, UPPER_LEFT, MIDDLE],
  [TOP, UPPER_RIGHT, LOWER_RIGHT, BOTTOM, UPPER_LEFT, MIDDLE],
];
const BLANK = 10;

function clamp01(value) {
  return Math.min(1, Math.max(0, value));
}

function smoothstep(value) {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

function two(value) {
  return value < 10 ? `0${value}` : `${value}`;
}

export function readClock(instant, options) {
  const date = new Date(instant);
  const hours = date.getHours();
  const shown = options.hour24 ? hours : hours % 12 === 0 ? 12 : hours % 12;
  const hourText = options.hour24 ? two(shown) : shown < 10 ? ` ${shown}` : `${shown}`;
  const base = `${hourText}:${two(date.getMinutes())}`;
  return {
    text: options.seconds ? `${base}:${two(date.getSeconds())}` : base,
    period: options.hour24 ? "" : hours < 12 ? "AM" : "PM",
  };
}

function thicknessFor(height) {
  return Math.max(1, Math.round(height / 9));
}

function widthFor(height) {
  return Math.max(3, Math.round(height * WIDTH_RATIO));
}

function layoutWidth(height, elements) {
  const t = thicknessFor(height);
  const w = widthFor(height);
  let total = 0;
  for (const element of elements) total += element === ":" ? t : w;
  return total + t * (elements.length - 1);
}

function elementsFor(withSeconds) {
  return withSeconds ? ["d", "d", ":", "d", "d", ":", "d", "d"] : ["d", "d", ":", "d", "d"];
}

function pickHeight(cols, rows, withSeconds) {
  const elements = elementsFor(withSeconds);
  const limit = Math.min(MAX_HEIGHT, Math.floor(rows * 2 * HEIGHT_SHARE));
  for (let height = limit; height >= MIN_HEIGHT; height--) {
    if (
      layoutWidth(height, elements) <= Math.min(cols, Math.max(cols * WIDTH_SHARE, MIN_WIDTH_FLOOR))
    )
      return height;
  }
  return 0;
}

function segmentLit(segment, x, y, w, h, t) {
  const middleTop = (h - t) >> 1;
  const half = (t - 1) / 2;
  if (segment === TOP || segment === MIDDLE || segment === BOTTOM) {
    const top = segment === TOP ? 0 : segment === MIDDLE ? middleTop : h - t;
    if (y < top || y >= top + t) return false;
    const inset = Math.floor(Math.abs(y - top - half));
    return x >= inset && x < w - inset;
  }
  const upper = segment === UPPER_LEFT || segment === UPPER_RIGHT;
  const left = segment === UPPER_LEFT || segment === LOWER_LEFT;
  const x0 = left ? 0 : w - t;
  if (x < x0 || x >= x0 + t) return false;
  const inset = Math.floor(Math.abs(x - x0 - half));
  const start = upper ? 0 : middleTop;
  const end = upper ? middleTop + t : h;
  return y >= start + inset && y < end - inset;
}

function depthLevels(mask, w, h, t) {
  const reach = Math.max(1, Math.ceil(t / 2));
  const levels = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (mask[y * w + x] === 0) continue;
      let depth = reach;
      for (let r = 1; r < reach && depth === reach; r++) {
        for (let dy = -r; dy <= r && depth === reach; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const nx = x + dx;
            const ny = y + dy;
            const inside = nx >= 0 && ny >= 0 && nx < w && ny < h && mask[ny * w + nx] !== 0;
            if (!inside) {
              depth = r;
              break;
            }
          }
        }
      }
      levels[y * w + x] =
        reach === 1 ? 1 : EDGE_FLOOR + (1 - EDGE_FLOOR) * ((depth - 1) / (reach - 1));
    }
  }
  return levels;
}

function buildDigitMasks(w, h, t) {
  const masks = [];
  const ghost = new Float32Array(w * h);
  for (let digit = 0; digit < 10; digit++) {
    const mask = new Float32Array(w * h);
    for (const segment of DIGIT_SEGMENTS[digit]) {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (segmentLit(segment, x, y, w, h, t)) mask[y * w + x] = 1;
        }
      }
    }
    for (let i = 0; i < ghost.length; i++) if (mask[i] > 0) ghost[i] = 1;
    masks.push(depthLevels(mask, w, h, t));
  }
  masks.push(new Float32Array(w * h));
  return { masks, ghost };
}

function buildColonMask(t, h) {
  const mask = new Float32Array(t * h);
  const first = Math.max(0, Math.round(h * 0.3 - t / 2));
  const second = Math.min(h - t, Math.round(h * 0.7 - t / 2));
  for (const top of [first, second]) {
    for (let y = top; y < top + t; y++) for (let x = 0; x < t; x++) mask[y * t + x] = 1;
  }
  return mask;
}

function buildLayout(cols, rows, withSeconds) {
  const shown = withSeconds && pickHeight(cols, rows, true) > 0;
  const elements = elementsFor(shown);
  const height = pickHeight(cols, rows, shown);
  if (height === 0) return { height: 0, seconds: shown, elements };
  const t = thicknessFor(height);
  const w = widthFor(height);
  const { masks, ghost } = buildDigitMasks(w, height, t);
  const colonGhost = buildColonMask(t, height);
  const total = layoutWidth(height, elements);
  return {
    height,
    seconds: shown,
    elements,
    t,
    w,
    masks,
    ghost,
    colonGhost,
    colon: depthLevels(colonGhost, t, height, t),
    left: (cols - total) >> 1,
    total,
    cols,
    top: ((rows * 2 - height) >> 1) & ~1,
    scratch: new Float32Array(Math.max(w, t) * height),
  };
}

function buildField(cols, rows) {
  const xs = [];
  const ys = [];
  const phases = [];
  const cx = (cols - 1) / 2;
  const cy = (rows - 1) / 2;
  for (let row = 0, y = 0; y < rows; row++, y += DOT_SPACING_Y) {
    const shift = row % 2 === 0 ? 0 : DOT_SPACING_X / 2;
    for (let x = shift; x < cols; x += DOT_SPACING_X) {
      const dx = x - cx;
      const dy = (y - cy) * 2;
      xs.push(x);
      ys.push(y);
      phases.push(Math.hypot(dx, dy) / RIPPLE_WAVELENGTH);
    }
  }
  return { xs: Int32Array.from(xs), ys: Int32Array.from(ys), phases: Float32Array.from(phases) };
}

function emptySlots() {
  return Array.from({ length: 8 }, () => ({ current: BLANK, previous: BLANK, since: -10 }));
}

export function setup(ctx) {
  return {
    cols: ctx.cols,
    rows: ctx.rows,
    layout: buildLayout(ctx.cols, ctx.rows, ctx.params.seconds),
    layoutSeconds: ctx.params.seconds,
    field: buildField(ctx.cols, ctx.rows),
    slots: emptySlots(),
    slotKey: "",
  };
}

export function resize(ctx, state) {
  state.cols = ctx.cols;
  state.rows = ctx.rows;
  state.layout = buildLayout(ctx.cols, ctx.rows, state.layoutSeconds);
  state.field = buildField(ctx.cols, ctx.rows);
  return state;
}

function channels(color) {
  return [(color >> 16) & 255, (color >> 8) & 255, color & 255];
}

const BG = channels(BACKGROUND);

function mixColor(rgb, level, white) {
  const r = BG[0] + (rgb[0] + (255 - rgb[0]) * white - BG[0]) * level;
  const g = BG[1] + (rgb[1] + (255 - rgb[1]) * white - BG[1]) * level;
  const b = BG[2] + (rgb[2] + (255 - rgb[2]) * white - BG[2]) * level;
  return ((r & 255) << 16) | ((g & 255) << 8) | (b & 255);
}

function put(grid, cols, x, y, char, fg, bg) {
  const index = y * cols + x;
  grid.chars[index] = char;
  grid.fg[index] = fg;
  grid.bg[index] = bg;
}

function paintField(ctx, state, grid, rgb) {
  const amount = ctx.params.backdrop;
  if (amount <= 0) return;
  const { xs, ys, phases } = state.field;
  const wave = (ctx.time * Math.PI * 2) / BREATH_PERIOD;
  for (let i = 0; i < xs.length; i++) {
    const breath = 0.5 + 0.5 * Math.sin(wave - phases[i] * Math.PI * 2);
    const level = amount * (0.08 + 0.3 * breath);
    const glyph = breath > 0.82 ? 2 : breath > 0.45 ? 1 : 0;
    put(grid, ctx.cols, xs[i], ys[i], DOT_CHARS[glyph], mixColor(rgb, level, 0), BACKGROUND);
  }
}

function paintGlyph(layout, grid, x0, width, levels, ghost, rgb, white, time) {
  const { height } = layout;
  const firstRow = layout.top >> 1;
  const lastRow = (layout.top + height - 1) >> 1;
  const ghostColor = mixColor(rgb, GHOST_COLOR_LEVEL, 0);
  for (let cy = firstRow; cy <= lastRow; cy++) {
    for (let x = 0; x < width; x++) {
      const topY = cy * 2 - layout.top;
      const bottomY = topY + 1;
      const topLevel = topY >= 0 ? levels[topY * width + x] : 0;
      const bottomLevel = bottomY < height ? levels[bottomY * width + x] : 0;
      const lit = (topLevel > 0 ? 1 : 0) + (bottomLevel > 0 ? 1 : 0);
      if (lit === 0) {
        const hasGhost =
          (topY >= 0 && ghost[topY * width + x] > 0) ||
          (bottomY < height && ghost[bottomY * width + x] > 0);
        if (hasGhost) put(grid, layout.cols, x0 + x, cy, GHOST_CHAR, ghostColor, BACKGROUND);
        continue;
      }
      const sheen =
        0.5 + 0.5 * Math.sin((x0 + x + cy * 2) * SHEEN_SLANT * 6 - time * SHEEN_SPEED * 3);
      const level =
        ((topLevel + bottomLevel) / lit) * (CORE_BASE + (1 - CORE_BASE) * sheen * sheen);
      const glyph = RAMP[Math.min(RAMP.length - 1, Math.floor(level * RAMP.length))];
      const shade = 0.82 + 0.18 * (1 - (cy * 2 - layout.top) / height);
      put(
        grid,
        layout.cols,
        x0 + x,
        cy,
        glyph,
        mixColor(rgb, Math.min(1, (0.68 + 0.32 * level) * shade), white),
        BACKGROUND,
      );
    }
  }
}

function paintDigit(layout, grid, x0, slot, time, rgb) {
  const { w, height, masks, ghost, scratch } = layout;
  const progress = smoothstep((time - slot.since) / CHANGE_SECONDS);
  const from = masks[slot.previous];
  const to = masks[slot.current];
  for (let i = 0; i < w * height; i++) scratch[i] = from[i] * (1 - progress) + to[i] * progress;
  const flash = progress < 1 ? FLASH_STRENGTH * Math.sin(progress * Math.PI) : 0;
  paintGlyph(layout, grid, x0, w, scratch, ghost, rgb, flash, time);
}

function paintColon(layout, grid, x0, level, rgb, time) {
  const { t, height, colon, colonGhost, scratch } = layout;
  for (let i = 0; i < t * height; i++) scratch[i] = colon[i] * level;
  paintGlyph(layout, grid, x0, t, scratch, colonGhost, rgb, 0, time);
}

function digitOf(char) {
  const code = char.charCodeAt(0) - 48;
  return code >= 0 && code <= 9 ? code : BLANK;
}

function syncSlots(state, text, time) {
  const key = text.length.toString();
  const animate = state.slotKey === key;
  const digits = [];
  for (let i = text.length - 1; i >= 0; i--) if (text[i] !== ":") digits.push(digitOf(text[i]));
  digits.forEach((digit, j) => {
    const slot = state.slots[j];
    if (slot.current === digit) return;
    slot.previous = slot.current;
    slot.current = digit;
    slot.since = animate ? time : -10;
  });
  state.slotKey = key;
}

function colonLevel(blink, instant) {
  if (!blink) return 1;
  const phase = (instant % 1000) / 1000;
  return phase < 0.5 ? 1 : smoothstep(1 - (phase - 0.5) * 6);
}

export function frame(ctx, state, grid) {
  const { seconds, hour24 } = ctx.params;
  if (seconds !== state.layoutSeconds) {
    state.layoutSeconds = seconds;
    state.layout = buildLayout(ctx.cols, ctx.rows, seconds);
  }
  const now = Date.now();
  const reading = readClock(now, { seconds: state.layout.seconds, hour24 });
  const rgb = channels(ctx.params.color);
  paintField(ctx, state, grid, rgb);
  const layout = state.layout;
  if (layout.height === 0) return;
  syncSlots(state, reading.text, ctx.time);

  const gap = layout.t;
  const blank = reading.text[0] === " ";
  const shift = blank ? (layout.w + gap) >> 1 : 0;
  const level = colonLevel(ctx.params.blink, now);
  let x = layout.left + shift;
  let digitIndex = reading.text.replaceAll(":", "").length - 1;
  for (let i = 0; i < layout.elements.length; i++) {
    const isColon = layout.elements[i] === ":";
    const skipped = !isColon && blank && i === 0;
    if (!skipped) {
      if (isColon) paintColon(layout, grid, x, level, rgb, ctx.time);
      else paintDigit(layout, grid, x, state.slots[digitIndex], ctx.time, rgb);
      x += (isColon ? layout.t : layout.w) + gap;
    }
    if (!isColon) digitIndex--;
  }
  if (reading.period !== "") {
    const row = ((layout.top + layout.height + 1) >> 1) + 1;
    const start = layout.left + layout.total - shift - 2;
    const color = mixColor(rgb, 0.55, 0);
    for (let i = 0; i < reading.period.length; i++) {
      const column = start + i;
      if (column >= 0 && column < ctx.cols && row < ctx.rows) {
        put(grid, ctx.cols, column, row, reading.period.charCodeAt(i), color, BACKGROUND);
      }
    }
  }
}
