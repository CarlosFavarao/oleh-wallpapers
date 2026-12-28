function finite(x) {
  return Number.isFinite(x) ? x : 0;
}

function smoothstep(edge0, edge1, x) {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = Math.min(Math.max((x - edge0) / (edge1 - edge0), 0), 1);
  return t * t * (3 - 2 * t);
}

function remap(x, inMin, inMax, outMin, outMax) {
  if (inMin === inMax) return outMin;
  return outMin + ((x - inMin) * (outMax - outMin)) / (inMax - inMin);
}

function hash(i, j, k) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function noise(x, y, z) {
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
}

function mixColor(a, b, t) {
  const amount = Math.min(Math.max(t, 0), 1);
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const r = Math.round(ar + (((b >> 16) & 255) - ar) * amount);
  const g = Math.round(ag + (((b >> 8) & 255) - ag) * amount);
  const bl = Math.round(ab + ((b & 255) - ab) * amount);
  return (r << 16) | (g << 8) | bl;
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

function driftParticles(grid, ctx, count, seed, glyphs, speed, left, right, top, bottom, color) {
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
    const t = r1 + ctx.time * v / w;
    const x = x0 + (t - Math.floor(t)) * w;
    const y = y0 + r2 * h + Math.sin(ctx.time + r3 * 2 * Math.PI);
    const column = Math.floor(x);
    const row = Math.floor(y);
    if (column >= 0 && column < ctx.cols && row >= 0 && row < ctx.rows) {
      const index = row * ctx.cols + column;
      grid.chars[index] = glyphs[Math.floor(r3 * glyphs.length)];
      grid.fg[index] = color;
    }
  }
}

const n25_chars = [" ", " ", " ", ".", "·", ":"];
const n36_chars = [" ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", ".", "~"];
const n148_chars = [" ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", ".", ",", "'"];
const n41_glyphs = [183, 46];
const n117_glyphs = [111, 9675, 79, 176];
const n119_glyphs = [111, 9675, 79, 176];
const n121_glyphs = [111, 9675, 79, 176];
const n126_glyphs = [111, 9675, 79, 176];
const n128_glyphs = [111, 9675, 79, 176];
const n130_glyphs = [111, 9675, 79, 176];

export function frame(ctx, state, grid) {
  const n3_value = mixColor(ctx.params["water"], 0x9fe6ff, 0.3);
  const n4_value = mixColor(ctx.params["water"], 0x01050b, 0.9);
  const n9_value = ctx.time * 0.21;
  const n10_value = ctx.time * (-0.13);
  const n26_value = mixColor(n3_value, 0xe8fbff, 0.45);
  const n27_value = ctx.time * 0.35;
  const n44_value = ctx.params["speed"] === 0 ? 0 : 140 / ctx.params["speed"];
  const n45_cycle = ctx.time / n44_value + 0.4;
  const n45_progress = n45_cycle - Math.floor(n45_cycle);
  const n45_value = n44_value === 0 ? (-64) : (-64) + (ctx.cols - (-64)) * (1 - Math.abs(2 * n45_progress - 1));
  const n45_back = n44_value !== 0 && n45_progress >= 0.5 ? 1 : 0;
  const n46_value = 0.36 * ctx.rows;
  const n47_x = n45_value + (noise(ctx.time * 0.12, 4, 0) * 2 - 1) * 3;
  const n47_y = n46_value + (noise(ctx.time * 0.12, 4, 7) * 2 - 1) * 3;
  const n48_value = 2.7 === 0 ? n47_x : n47_x + 1.2 * Math.sin(2 * Math.PI * (ctx.time / 2.7 + 0.31));
  const n49_value = 3.5 === 0 ? n47_y : n47_y + 0.7 * Math.sin(2 * Math.PI * (ctx.time / 3.5 + 0.23));
  const n51_value = 3.2 === 0 ? n47_x : n47_x + 1.2 * Math.sin(2 * Math.PI * (ctx.time / 3.2 + 0.62));
  const n52_value = 4.1 === 0 ? n47_y : n47_y + 0.7 * Math.sin(2 * Math.PI * (ctx.time / 4.1 + 0.46));
  const n54_value = 3.7 === 0 ? n47_x : n47_x + 1.2 * Math.sin(2 * Math.PI * (ctx.time / 3.7 + 0.9299999999999999));
  const n55_value = 4.699999999999999 === 0 ? n47_y : n47_y + 0.7 * Math.sin(2 * Math.PI * (ctx.time / 4.699999999999999 + 0.6900000000000001));
  const n60_value = ctx.params["speed"] === 0 ? 0 : 6 / ctx.params["speed"];
  const n61_value = 0.03 * ctx.cols;
  const n62_value = ctx.rows + (-6);
  const n63_value = 0 + (-0.06);
  const n64_value = n60_value === 0 ? n61_value : n61_value + 0.3 * Math.sin(2 * Math.PI * (ctx.time / n60_value + n63_value));
  const n65_value = n62_value - 8;
  const n67_value = 0 + (-0.12);
  const n68_value = n60_value === 0 ? n61_value : n61_value + 0.9 * Math.sin(2 * Math.PI * (ctx.time / n60_value + n67_value));
  const n69_value = n62_value - 16;
  const n71_value = 0 + (-0.18);
  const n72_value = n60_value === 0 ? n61_value : n61_value + 1.6 * Math.sin(2 * Math.PI * (ctx.time / n60_value + n71_value));
  const n73_value = n62_value - 24;
  const n75_value = 0 + (-0.24);
  const n76_value = n60_value === 0 ? n61_value : n61_value + 2.3 * Math.sin(2 * Math.PI * (ctx.time / n60_value + n75_value));
  const n77_value = n62_value - 32;
  const n79_value = 0 + (-0.3);
  const n80_value = n60_value === 0 ? n61_value : n61_value + 3 * Math.sin(2 * Math.PI * (ctx.time / n60_value + n79_value));
  const n81_value = n62_value - 40;
  const n87_value = ctx.params["speed"] === 0 ? 0 : 6 / ctx.params["speed"];
  const n88_value = 0.4 * ctx.cols;
  const n89_value = ctx.rows + (-5);
  const n90_value = 0.35 + (-0.06);
  const n91_value = n87_value === 0 ? n88_value : n88_value + 0.3 * Math.sin(2 * Math.PI * (ctx.time / n87_value + n90_value));
  const n92_value = n89_value - 8;
  const n94_value = 0.35 + (-0.12);
  const n95_value = n87_value === 0 ? n88_value : n88_value + 0.9 * Math.sin(2 * Math.PI * (ctx.time / n87_value + n94_value));
  const n96_value = n89_value - 16;
  const n98_value = 0.35 + (-0.18);
  const n99_value = n87_value === 0 ? n88_value : n88_value + 1.6 * Math.sin(2 * Math.PI * (ctx.time / n87_value + n98_value));
  const n100_value = n89_value - 24;
  const n102_value = 0.35 + (-0.24);
  const n103_value = n87_value === 0 ? n88_value : n88_value + 2.3 * Math.sin(2 * Math.PI * (ctx.time / n87_value + n102_value));
  const n104_value = n89_value - 32;
  const n106_value = 0.35 + (-0.3);
  const n107_value = n87_value === 0 ? n88_value : n88_value + 3 * Math.sin(2 * Math.PI * (ctx.time / n87_value + n106_value));
  const n108_value = n89_value - 40;
  const n114_value = 0.11 + (-0.004);
  const n115_value = 0.11 + 0.004;
  const n116_value = 0.5 < ctx.params["bubbles"] ? 0 : 1;
  const n118_value = 1.5 < ctx.params["bubbles"] ? 0 : 1;
  const n120_value = 2.5 < ctx.params["bubbles"] ? 0 : 1;
  const n123_value = 0.67 + (-0.004);
  const n124_value = 0.67 + 0.004;
  const n125_value = 0.5 < ctx.params["bubbles"] ? 0 : 1;
  const n127_value = 1.5 < ctx.params["bubbles"] ? 0 : 1;
  const n129_value = 2.5 < ctx.params["bubbles"] ? 0 : 1;
  const n150_value = ctx.rows * 0.935;
  const n151_value = ctx.cols * 0.62;
  const n152_value = n150_value - 11;
  const n154_value = ctx.cols * 0.73;
  const n155_value = n150_value - 6;
  const n157_value = ctx.cols * 0.06;
  const n158_value = n150_value - 5;
  const n160_value = ctx.cols * 0.21;
  const n161_value = n150_value - 14;
  const n167_value = ctx.params["speed"] === 0 ? 0 : 110 / ctx.params["speed"];
  const n168_cycle = ctx.time / n167_value + 0.1;
  const n168_progress = n168_cycle - Math.floor(n168_cycle);
  const n168_value = n167_value === 0 ? (-36) : (-36) + (ctx.cols - (-36)) * (1 - Math.abs(2 * n168_progress - 1));
  const n168_back = n167_value !== 0 && n168_progress >= 0.5 ? 1 : 0;
  const n169_value = 0.3 * ctx.rows;
  const n170_value = 5.3 === 0 ? n169_value : n169_value + 0.8 * Math.sin(2 * Math.PI * (ctx.time / 5.3 + 0.1));
  const n171_value = remap(2, 0, 1, n170_value, 100000);
  const n173_value = remap(2, 1, 2, n170_value, 100000);
  const n175_value = remap(2, 2, 3, n170_value, 100000);
  const n180_value = ctx.params["speed"] === 0 ? 0 : 70 / ctx.params["speed"];
  const n181_cycle = ctx.time / n180_value + 0.55;
  const n181_progress = n181_cycle - Math.floor(n181_cycle);
  const n181_value = n180_value === 0 ? (-36) : (-36) + (ctx.cols - (-36)) * (1 - Math.abs(2 * n181_progress - 1));
  const n181_back = n180_value !== 0 && n181_progress >= 0.5 ? 1 : 0;
  const n182_value = 0.5 * ctx.rows;
  const n183_value = 5.3 === 0 ? n182_value : n182_value + 0.8 * Math.sin(2 * Math.PI * (ctx.time / 5.3 + 0.55));
  const n184_value = remap(1, 0, 1, n183_value, 100000);
  const n186_value = remap(1, 1, 2, n183_value, 100000);
  const n188_value = remap(1, 2, 3, n183_value, 100000);
  const n193_value = ctx.params["speed"] === 0 ? 0 : 56 / ctx.params["speed"];
  const n194_cycle = ctx.time / n193_value + 0.3;
  const n194_progress = n194_cycle - Math.floor(n194_cycle);
  const n194_value = n193_value === 0 ? (-36) : (-36) + (ctx.cols - (-36)) * (1 - Math.abs(2 * n194_progress - 1));
  const n194_back = n193_value !== 0 && n194_progress >= 0.5 ? 1 : 0;
  const n195_value = 0.64 * ctx.rows;
  const n196_value = 5.3 === 0 ? n195_value : n195_value + 0.8 * Math.sin(2 * Math.PI * (ctx.time / 5.3 + 0.3));
  const n197_value = remap(0, 0, 1, n196_value, 100000);
  const n199_value = remap(0, 1, 2, n196_value, 100000);
  const n201_value = remap(0, 2, 3, n196_value, 100000);
  const n206_value = ctx.params["speed"] === 0 ? 0 : 64 / ctx.params["speed"];
  const n207_cycle = ctx.time / n206_value + 0.8;
  const n207_progress = n207_cycle - Math.floor(n207_cycle);
  const n207_value = n206_value === 0 ? (-36) : (-36) + (ctx.cols - (-36)) * (1 - Math.abs(2 * n207_progress - 1));
  const n207_back = n206_value !== 0 && n207_progress >= 0.5 ? 1 : 0;
  const n208_value = 0.18 * ctx.rows;
  const n209_value = 5.3 === 0 ? n208_value : n208_value + 0.8 * Math.sin(2 * Math.PI * (ctx.time / 5.3 + 0.8));
  const n210_value = remap(0, 0, 1, n209_value, 100000);
  const n212_value = remap(0, 1, 2, n209_value, 100000);
  const n214_value = remap(0, 2, 3, n209_value, 100000);
  const n219_value = ctx.params["speed"] === 0 ? 0 : 84 / ctx.params["speed"];
  const n220_cycle = ctx.time / n219_value + 0.05;
  const n220_progress = n220_cycle - Math.floor(n220_cycle);
  const n220_value = n219_value === 0 ? (-36) : (-36) + (ctx.cols - (-36)) * (1 - Math.abs(2 * n220_progress - 1));
  const n220_back = n219_value !== 0 && n220_progress >= 0.5 ? 1 : 0;
  const n221_value = 0.72 * ctx.rows;
  const n222_value = 5.3 === 0 ? n221_value : n221_value + 0.8 * Math.sin(2 * Math.PI * (ctx.time / 5.3 + 0.05));
  const n223_value = remap(1, 0, 1, n222_value, 100000);
  const n225_value = remap(1, 1, 2, n222_value, 100000);
  const n227_value = remap(1, 2, 3, n222_value, 100000);
  const n233_value = ctx.params["speed"] === 0 ? 0 : 6 / ctx.params["speed"];
  const n234_value = 0.16 * ctx.cols;
  const n235_value = ctx.rows + 1;
  const n236_value = 0.6 + (-0.06);
  const n237_value = n233_value === 0 ? n234_value : n234_value + 0.3 * Math.sin(2 * Math.PI * (ctx.time / n233_value + n236_value));
  const n238_value = n235_value - 8;
  const n240_value = 0.6 + (-0.12);
  const n241_value = n233_value === 0 ? n234_value : n234_value + 0.9 * Math.sin(2 * Math.PI * (ctx.time / n233_value + n240_value));
  const n242_value = n235_value - 16;
  const n244_value = 0.6 + (-0.18);
  const n245_value = n233_value === 0 ? n234_value : n234_value + 1.6 * Math.sin(2 * Math.PI * (ctx.time / n233_value + n244_value));
  const n246_value = n235_value - 24;
  const n248_value = 0.6 + (-0.24);
  const n249_value = n233_value === 0 ? n234_value : n234_value + 2.3 * Math.sin(2 * Math.PI * (ctx.time / n233_value + n248_value));
  const n250_value = n235_value - 32;
  const n252_value = 0.6 + (-0.3);
  const n253_value = n233_value === 0 ? n234_value : n234_value + 3 * Math.sin(2 * Math.PI * (ctx.time / n233_value + n252_value));
  const n254_value = n235_value - 40;
  const n260_value = ctx.params["speed"] === 0 ? 0 : 6 / ctx.params["speed"];
  const n261_value = 0.88 * ctx.cols;
  const n262_value = ctx.rows + 3;
  const n263_value = 0.2 + (-0.06);
  const n264_value = n260_value === 0 ? n261_value : n261_value + 0.3 * Math.sin(2 * Math.PI * (ctx.time / n260_value + n263_value));
  const n265_value = n262_value - 8;
  const n267_value = 0.2 + (-0.12);
  const n268_value = n260_value === 0 ? n261_value : n261_value + 0.9 * Math.sin(2 * Math.PI * (ctx.time / n260_value + n267_value));
  const n269_value = n262_value - 16;
  const n271_value = 0.2 + (-0.18);
  const n272_value = n260_value === 0 ? n261_value : n261_value + 1.6 * Math.sin(2 * Math.PI * (ctx.time / n260_value + n271_value));
  const n273_value = n262_value - 24;
  const n275_value = 0.2 + (-0.24);
  const n276_value = n260_value === 0 ? n261_value : n261_value + 2.3 * Math.sin(2 * Math.PI * (ctx.time / n260_value + n275_value));
  const n277_value = n262_value - 32;
  const n279_value = 0.2 + (-0.3);
  const n280_value = n260_value === 0 ? n261_value : n261_value + 3 * Math.sin(2 * Math.PI * (ctx.time / n260_value + n279_value));
  const n281_value = n262_value - 40;
  {
    const cols = ctx.cols;
    const rows = ctx.rows;
    const cell = { x: 0, y: 0, u: 0, v: 0 };
    const lastRow = rows - 1;
    const n30_value_columns = new Array(cols);
    for (let column = 0; column < cols; column++) {
      cell.x = column;
      const n28_value = cell.x + n27_value;
      const n29_value = Math.floor(n28_value);
      const n30_value = n29_value * 12.9898;
      n30_value_columns[column] = n30_value;
    }
    for (let row = 0; row < rows; row++) {
      cell.y = row;
      cell.v = lastRow === 0 ? 0 : row / lastRow;
      const n5_value = smoothstep((-0.15), 1.05, cell.v);
      const n6_value = mixColor(n3_value, n4_value, finite(n5_value));
      const n7_value = cell.y * 0.55;
      const n20_value = 1 - n5_value;
      const n21_value = n20_value * n20_value;
      const n31_value = cell.y * 78.233;
      for (let column = 0; column < cols; column++) {
        const index = row * cols + column;
        cell.x = column;
        const n30_value = n30_value_columns[column];
        const n8_value = cell.x + n7_value;
        const n11_value = n8_value * 0.045;
        const n12_value = n8_value * 0.019;
        const n13_value = n11_value + n9_value;
        const n14_value = n12_value + 1.7;
        const n15_value = n14_value + n10_value;
        const n16_value = Math.sin(n13_value);
        const n17_value = Math.sin(n15_value);
        const n18_value = n16_value * n17_value;
        const n19_value = smoothstep(0.2, 0.9, n18_value);
        const n22_value = n19_value * n21_value;
        const n23_value = n22_value * 0.35;
        const n24_value = mixColor(n6_value, 0xc6f4ff, finite(n23_value));
        const n25_value = n25_chars[Math.round(Math.min(Math.max(finite(n22_value), 0), 1) * 5)];
        const n32_value = n30_value + n31_value;
        const n33_value = Math.sin(n32_value);
        const n34_value = n33_value * 43758.5453;
        const n35_value = n34_value - Math.floor(n34_value);
        const n36_value = n36_chars[Math.round(Math.min(Math.max(finite(n35_value), 0), 1) * 21)];
        const n37_value = n22_value < 0.3 ? 0 : 1;
        const n38_value = n37_value >= 0.5 ? n25_value : n36_value;
        const n39_value = n37_value >= 0.5 ? n26_value : n4_value;
        const d0_char = n38_value.codePointAt(0) ?? 32;
        grid.chars[index] = d0_char;
        grid.fg[index] = n39_value;
        grid.bg[index] = n24_value;
      }
    }
  }
  driftParticles(grid, ctx, 90, 3, n41_glyphs, 0.12, 0, 1, 0.04, 0.86, 0x5d8fae);
  grid.sprite(ctx.sprites["school-1"], finite(n48_value), finite(n49_value), { flip: finite(n45_back) >= 0.5 });
  grid.sprite(ctx.sprites["school-2"], finite(n51_value), finite(n52_value), { flip: finite(n45_back) >= 0.5 });
  grid.sprite(ctx.sprites["school-3"], finite(n54_value), finite(n55_value), { flip: finite(n45_back) >= 0.5 });
  grid.sprite(ctx.sprites["kelp-1"], finite(n64_value), finite(n65_value), { flip: false });
  grid.sprite(ctx.sprites["kelp-2"], finite(n68_value), finite(n69_value), { flip: false });
  grid.sprite(ctx.sprites["kelp-3"], finite(n72_value), finite(n73_value), { flip: false });
  grid.sprite(ctx.sprites["kelp-4"], finite(n76_value), finite(n77_value), { flip: false });
  grid.sprite(ctx.sprites["kelp-5"], finite(n80_value), finite(n81_value), { flip: false });
  grid.sprite(ctx.sprites["kelp-1"], finite(n91_value), finite(n92_value), { flip: false });
  grid.sprite(ctx.sprites["kelp-2"], finite(n95_value), finite(n96_value), { flip: false });
  grid.sprite(ctx.sprites["kelp-3"], finite(n99_value), finite(n100_value), { flip: false });
  grid.sprite(ctx.sprites["kelp-4"], finite(n103_value), finite(n104_value), { flip: false });
  grid.sprite(ctx.sprites["kelp-5"], finite(n107_value), finite(n108_value), { flip: false });
  riseParticles(grid, ctx, 8, 1, n117_glyphs, 0.6, finite(n114_value), finite(n115_value), finite(n116_value), 0.94, 0xd6f3ff);
  riseParticles(grid, ctx, 8, 2, n119_glyphs, 0.75, finite(n114_value), finite(n115_value), finite(n118_value), 0.94, 0xd6f3ff);
  riseParticles(grid, ctx, 8, 3, n121_glyphs, 0.8999999999999999, finite(n114_value), finite(n115_value), finite(n120_value), 0.94, 0xd6f3ff);
  riseParticles(grid, ctx, 8, 1, n126_glyphs, 0.6, finite(n123_value), finite(n124_value), finite(n125_value), 0.86, 0xd6f3ff);
  riseParticles(grid, ctx, 8, 2, n128_glyphs, 0.75, finite(n123_value), finite(n124_value), finite(n127_value), 0.86, 0xd6f3ff);
  riseParticles(grid, ctx, 8, 3, n130_glyphs, 0.8999999999999999, finite(n123_value), finite(n124_value), finite(n129_value), 0.86, 0xd6f3ff);
  {
    const cols = ctx.cols;
    const rows = ctx.rows;
    const cell = { x: 0, y: 0, u: 0, v: 0 };
    const lastRow = rows - 1;
    const n136_value_columns = new Array(cols);
    const n138_value_columns = new Array(cols);
    for (let column = 0; column < cols; column++) {
      cell.x = column;
      const n134_value = cell.x * 0.05;
      const n135_value = Math.sin(n134_value);
      const n136_value = remap(n135_value, (-1), 1, 0.9, 0.915);
      const n138_value = cell.x * 12.9898;
      n136_value_columns[column] = n136_value;
      n138_value_columns[column] = n138_value;
    }
    for (let row = 0; row < rows; row++) {
      cell.y = row;
      cell.v = lastRow === 0 ? 0 : row / lastRow;
      const n139_value = cell.y * 78.233;
      for (let column = 0; column < cols; column++) {
        const index = row * cols + column;
        const n136_value = n136_value_columns[column];
        const n138_value = n138_value_columns[column];
        const n137_value = cell.v < n136_value ? 0 : 1;
        if (n137_value >= 0.5) {
          const n140_value = n138_value + n139_value;
          const n141_value = Math.sin(n140_value);
          const n142_value = n141_value * 43758.5453;
          const n143_value = n142_value - Math.floor(n142_value);
          const n144_value = n143_value * 0.1;
          const n145_value = smoothstep(n136_value, 1, cell.v);
          const n146_value = mixColor(0x8f7a52, 0x2b2115, finite(n145_value));
          const n147_value = mixColor(n146_value, 0xc2ad80, finite(n144_value));
          const n148_value = n148_chars[Math.round(Math.min(Math.max(finite(n143_value), 0), 1) * 14)];
          const d21_char = n148_value.codePointAt(0) ?? 32;
          grid.chars[index] = d21_char;
          grid.fg[index] = 0xb39d72;
          grid.bg[index] = n147_value;
        }
      }
    }
  }
  grid.sprite(ctx.sprites["rock-large"], finite(n151_value), finite(n152_value), { flip: false });
  grid.sprite(ctx.sprites["rock-small"], finite(n154_value), finite(n155_value), { flip: false });
  grid.sprite(ctx.sprites["rock-flat"], finite(n157_value), finite(n158_value), { flip: false });
  grid.sprite(ctx.sprites["coral"], finite(n160_value), finite(n161_value), { flip: false });
  grid.sprite(ctx.sprites["ember"], finite(n168_value), finite(n171_value), { flip: finite(n168_back) >= 0.5 });
  grid.sprite(ctx.sprites["azure"], finite(n168_value), finite(n173_value), { flip: finite(n168_back) >= 0.5 });
  grid.sprite(ctx.sprites["angel"], finite(n168_value), finite(n175_value), { flip: finite(n168_back) >= 0.5 });
  grid.sprite(ctx.sprites["ember"], finite(n181_value), finite(n184_value), { flip: finite(n181_back) >= 0.5 });
  grid.sprite(ctx.sprites["azure"], finite(n181_value), finite(n186_value), { flip: finite(n181_back) >= 0.5 });
  grid.sprite(ctx.sprites["angel"], finite(n181_value), finite(n188_value), { flip: finite(n181_back) >= 0.5 });
  grid.sprite(ctx.sprites["ember"], finite(n194_value), finite(n197_value), { flip: finite(n194_back) >= 0.5 });
  grid.sprite(ctx.sprites["azure"], finite(n194_value), finite(n199_value), { flip: finite(n194_back) >= 0.5 });
  grid.sprite(ctx.sprites["angel"], finite(n194_value), finite(n201_value), { flip: finite(n194_back) >= 0.5 });
  grid.sprite(ctx.sprites["kelp-1"], finite(n237_value), finite(n238_value), { flip: false });
  grid.sprite(ctx.sprites["kelp-2"], finite(n241_value), finite(n242_value), { flip: false });
  grid.sprite(ctx.sprites["kelp-3"], finite(n245_value), finite(n246_value), { flip: false });
  grid.sprite(ctx.sprites["kelp-4"], finite(n249_value), finite(n250_value), { flip: false });
  grid.sprite(ctx.sprites["kelp-5"], finite(n253_value), finite(n254_value), { flip: false });
  grid.sprite(ctx.sprites["kelp-1"], finite(n264_value), finite(n265_value), { flip: false });
  grid.sprite(ctx.sprites["kelp-2"], finite(n268_value), finite(n269_value), { flip: false });
  grid.sprite(ctx.sprites["kelp-3"], finite(n272_value), finite(n273_value), { flip: false });
  grid.sprite(ctx.sprites["kelp-4"], finite(n276_value), finite(n277_value), { flip: false });
  grid.sprite(ctx.sprites["kelp-5"], finite(n280_value), finite(n281_value), { flip: false });
  grid.sprite(ctx.sprites["ember"], finite(n207_value), finite(n210_value), { flip: finite(n207_back) >= 0.5 });
  grid.sprite(ctx.sprites["azure"], finite(n207_value), finite(n212_value), { flip: finite(n207_back) >= 0.5 });
  grid.sprite(ctx.sprites["angel"], finite(n207_value), finite(n214_value), { flip: finite(n207_back) >= 0.5 });
  grid.sprite(ctx.sprites["ember"], finite(n220_value), finite(n223_value), { flip: finite(n220_back) >= 0.5 });
  grid.sprite(ctx.sprites["azure"], finite(n220_value), finite(n225_value), { flip: finite(n220_back) >= 0.5 });
  grid.sprite(ctx.sprites["angel"], finite(n220_value), finite(n227_value), { flip: finite(n220_back) >= 0.5 });
}
