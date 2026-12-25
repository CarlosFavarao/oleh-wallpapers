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

function gradient(t, positions, colors) {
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
}

function glyphAt(rows, column, row) {
  if (row !== (row | 0) || row < 0 || row >= rows.length) return " ";
  const line = rows[row];
  if (column !== (column | 0) || column < 0 || column >= line.length) return " ";
  return line[column];
}

const n16_chars = [" ", ".", "·", "~", "≈"];
const n32_rows = [["O"]];
const n34_rows = [[" ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " "], [" ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", " ", " ", " "], [" ", " ", " ", " ", " ", " ", " ", " ", " ", " ", ":", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", " "], [" ", " ", " ", " ", " ", " ", " ", " ", " ", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", " ", " ", " ", ":", ";"], [" ", " ", " ", " ", " ", " ", " ", " ", " ", ":", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":"], [" ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", ";", ":", ";", ":", ";", ":", ";", ":", ";", " ", " ", " ", " ", " "], [" ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " "]];
const n35_rows = [[" ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", "_", "_", ".", "-", "-", "\"", "\"", "\"", "\"", "-", "-", ".", "_", "_", " ", " ", " ", " ", " "], [" ", " ", " ", " ", "|", "\\", " ", " ", " ", " ", ".", "-", "\"", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", "\"", "-", ".", " ", " "], [" ", " ", " ", " ", "|", " ", "\\", " ", " ", "/", ":", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", "\\", " ", " "], [" ", " ", " ", " ", "|", " ", " ", "\\", "/", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", " ", "O", " ", ":", ";", ")", ">"], [" ", " ", " ", " ", "|", " ", " ", "/", "\\", ":", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", ";", ":", "/", " "], [" ", " ", " ", " ", "|", " ", "/", " ", " ", "\"", "-", ".", "_", "_", ";", ":", ";", ":", ";", ":", ";", ":", ";", "_", "_", ".", "-", "\"", "\"", "\""], [" ", " ", " ", " ", "|", "/", " ", " ", " ", " ", " ", " ", " ", " ", " ", "\"", "\"", "\"", "\"", "\"", "\"", "\"", "\"", " ", " ", " ", " ", " ", " ", " "]];
const n48_mirrored = [[" ", " ", " ", " ", "_", "_", "_", " ", " ", " ", " "], [" ", "_", "/", ".", ":", ".", ":", "\\", "/", "|", " "], ["\u003c", "\\", "_", ":", "o", ".", ":", "/", "\\", "|", " "], [" ", " ", " ", " ", "\"", "\"", " ", " ", " ", " ", " "]];
const n60_rows = [[">", "\u003c", "(", "(", "(", "°", ">"]];
const n73_mirrored = [["\u003c", ">", "\u003c"]];
const n84_rows = [[">", "\u003c", ">"]];
const n87_rows = [[">", "\u003c", ">"]];
const n90_rows = [[">", "\u003c", ">"]];
const n102_rows = [["o"]];
const n114_rows = [["°"]];
const n126_rows = [["O"]];
const n138_rows = [["o"]];
const n150_positions = [0, 1];
const n150_colors = [0x117a45, 0x3ddc84];
const n151_rows = [[" ", "(", "(", " "], [" ", " ", ")", ")"], [" ", "(", "(", " "], [" ", " ", ")", ")"], [" ", "(", "(", " "], [" ", " ", ")", ")"], [" ", "(", "(", " "], [" ", " ", ")", ")"], [" ", "(", "(", " "], [" ", " ", ")", ")"], [" ", "(", "(", " "], [" ", " ", ")", ")"], [" ", "(", "(", " "], [" ", " ", ")", ")"]];
const n164_positions = [0, 1];
const n164_colors = [0x1d7a3c, 0xa3e635];
const n165_rows = [[" ", " ", ".", " "], [" ", "\\", "|", "/"], [" ", " ", "|", " "], [" ", "\\", "|", " "], [" ", " ", "|", "/"], [" ", " ", "|", " "], [" ", "\\", "|", "/"], [" ", " ", "|", " "], [" ", "\\", "|", " "], [" ", " ", "|", "/"]];
const n178_positions = [0, 1];
const n178_colors = [0x0b7a5c, 0x34d399];
const n179_rows = [[" ", "}", "}"], ["{", "{", " "], [" ", "}", "}"], ["{", "{", " "], [" ", "}", "}"], ["{", "{", " "], [" ", "}", "}"], ["{", "{", " "], [" ", "}", "}"], ["{", "{", " "], [" ", "}", "}"], ["{", "{", " "], [" ", "}", "}"], ["{", "{", " "], [" ", "}", "}"], ["{", "{", " "]];

export function main(cell, ctx) {
  const n6_value = ctx.time * ctx.params["speed"];
  const n7_value = n6_value * 0.35;
  const n8_value = cell.x * 0.09;
  const n9_value = n8_value + n7_value;
  const n10_value = cell.y * 0.42;
  const n11_value = n6_value * 0.25;
  const n12_value = noise(n9_value, n10_value, n11_value);
  const n13_value = smoothstep(0.45, 0.88, n12_value);
  const n14_value = remap(cell.v, 0, 1, 1, 0.3);
  const n15_value = n13_value * n14_value;
  const n16_value = n16_chars[Math.round(Math.min(Math.max(finite(n15_value), 0), 1) * 4)];
  const n17_value = mixColor(ctx.params["water"], 0x9fe6ff, finite(n15_value));
  const n18_value = mixColor(ctx.params["water"], 0x01060d, finite(cell.v));
  const n19_value = n6_value * 3.4;
  const n20_value = n19_value + 14;
  const n21_value = ctx.cols + 60;
  const n22_value = n21_value === 0 ? 0 : n20_value - n21_value * Math.floor(n20_value / n21_value);
  const n23_value = n22_value - 30;
  const n24_value = ctx.rows * 0.36;
  const n25_value = n6_value * 0.9;
  const n26_value = Math.sin(n25_value);
  const n27_value = n26_value * 1.8;
  const n28_value = n24_value + n27_value;
  const n29_value = n23_value + 24;
  const n30_value = n28_value + 3;
  const n32_char = glyphAt(n32_rows, cell.x - Math.floor(finite(n29_value)), cell.y - Math.floor(finite(n30_value)));
  const n32_mask = n32_char === " " ? 0 : 1;
  const n34_char = glyphAt(n34_rows, cell.x - Math.floor(finite(n23_value)), cell.y - Math.floor(finite(n28_value)));
  const n34_mask = n34_char === " " ? 0 : 1;
  const n35_char = glyphAt(n35_rows, cell.x - Math.floor(finite(n23_value)), cell.y - Math.floor(finite(n28_value)));
  const n35_mask = n35_char === " " ? 0 : 1;
  const n36_value = n6_value * 5.2;
  const n37_value = n36_value + 31;
  const n38_value = ctx.cols + 22;
  const n39_value = n38_value === 0 ? 0 : n37_value - n38_value * Math.floor(n37_value / n38_value);
  const n40_value = ctx.cols + 11;
  const n41_value = n40_value - n39_value;
  const n42_value = ctx.rows * 0.58;
  const n43_value = n6_value * 1.3;
  const n44_value = Math.sin(n43_value);
  const n45_value = n44_value * 1.3;
  const n46_value = n42_value + n45_value;
  const n48_char = glyphAt(n48_mirrored, cell.x - Math.floor(finite(n41_value)), cell.y - Math.floor(finite(n46_value)));
  const n48_mask = n48_char === " " ? 0 : 1;
  const n49_value = n6_value * 8.6;
  const n50_value = n49_value + 40;
  const n51_value = ctx.cols + 14;
  const n52_value = n51_value === 0 ? 0 : n50_value - n51_value * Math.floor(n50_value / n51_value);
  const n53_value = n52_value - 7;
  const n54_value = ctx.rows * 0.2;
  const n55_value = n6_value * 1.7;
  const n56_value = Math.sin(n55_value);
  const n57_value = n56_value * 0.8;
  const n58_value = n54_value + n57_value;
  const n60_char = glyphAt(n60_rows, cell.x - Math.floor(finite(n53_value)), cell.y - Math.floor(finite(n58_value)));
  const n60_mask = n60_char === " " ? 0 : 1;
  const n61_value = n6_value * 6.4;
  const n62_value = n61_value + 5;
  const n63_value = ctx.cols + 6;
  const n64_value = n63_value === 0 ? 0 : n62_value - n63_value * Math.floor(n62_value / n63_value);
  const n65_value = ctx.cols + 3;
  const n66_value = n65_value - n64_value;
  const n67_value = ctx.rows * 0.8;
  const n68_value = n6_value * 2.1;
  const n69_value = Math.sin(n68_value);
  const n70_value = n69_value * 0.6;
  const n71_value = n67_value + n70_value;
  const n73_char = glyphAt(n73_mirrored, cell.x - Math.floor(finite(n66_value)), cell.y - Math.floor(finite(n71_value)));
  const n73_mask = n73_char === " " ? 0 : 1;
  const n74_value = n6_value * 4.2;
  const n75_value = n74_value + 22;
  const n76_value = ctx.cols + 11;
  const n77_value = n76_value === 0 ? 0 : n75_value - n76_value * Math.floor(n75_value / n76_value);
  const n78_value = n77_value - 8;
  const n79_value = ctx.rows * 0.5;
  const n80_value = n6_value * 1.1;
  const n81_value = Math.sin(n80_value);
  const n82_value = n79_value + n81_value;
  const n84_char = glyphAt(n84_rows, cell.x - Math.floor(finite(n78_value)), cell.y - Math.floor(finite(n82_value)));
  const n84_mask = n84_char === " " ? 0 : 1;
  const n85_value = n78_value + 5;
  const n86_value = n82_value + 2;
  const n87_char = glyphAt(n87_rows, cell.x - Math.floor(finite(n85_value)), cell.y - Math.floor(finite(n86_value)));
  const n87_mask = n87_char === " " ? 0 : 1;
  const n88_value = n78_value + 3;
  const n89_value = n82_value + (-2);
  const n90_char = glyphAt(n90_rows, cell.x - Math.floor(finite(n88_value)), cell.y - Math.floor(finite(n89_value)));
  const n90_mask = n90_char === " " ? 0 : 1;
  const n91_value = n6_value * 2.6;
  const n92_value = n91_value + 3;
  const n93_value = ctx.rows + 3;
  const n94_value = n93_value === 0 ? 0 : n92_value - n93_value * Math.floor(n92_value / n93_value);
  const n95_value = ctx.rows - n94_value;
  const n96_value = ctx.cols * 0.17;
  const n97_value = n6_value * 1.4;
  const n98_value = Math.sin(n97_value);
  const n99_value = n98_value * 1.5;
  const n100_value = n96_value + n99_value;
  const n102_char = glyphAt(n102_rows, cell.x - Math.floor(finite(n100_value)), cell.y - Math.floor(finite(n95_value)));
  const n102_mask = n102_char === " " ? 0 : 1;
  const n103_value = n6_value * 3.4;
  const n104_value = n103_value + 9;
  const n105_value = ctx.rows + 3;
  const n106_value = n105_value === 0 ? 0 : n104_value - n105_value * Math.floor(n104_value / n105_value);
  const n107_value = ctx.rows - n106_value;
  const n108_value = ctx.cols * 0.41;
  const n109_value = n6_value * 1.9;
  const n110_value = Math.sin(n109_value);
  const n111_value = n110_value * 1.5;
  const n112_value = n108_value + n111_value;
  const n114_char = glyphAt(n114_rows, cell.x - Math.floor(finite(n112_value)), cell.y - Math.floor(finite(n107_value)));
  const n114_mask = n114_char === " " ? 0 : 1;
  const n115_value = n6_value * 2.1;
  const n116_value = n115_value + 15;
  const n117_value = ctx.rows + 3;
  const n118_value = n117_value === 0 ? 0 : n116_value - n117_value * Math.floor(n116_value / n117_value);
  const n119_value = ctx.rows - n118_value;
  const n120_value = ctx.cols * 0.66;
  const n121_value = n6_value * 1.1;
  const n122_value = Math.sin(n121_value);
  const n123_value = n122_value * 1.5;
  const n124_value = n120_value + n123_value;
  const n126_char = glyphAt(n126_rows, cell.x - Math.floor(finite(n124_value)), cell.y - Math.floor(finite(n119_value)));
  const n126_mask = n126_char === " " ? 0 : 1;
  const n127_value = n6_value * 3;
  const n128_value = n127_value + 21;
  const n129_value = ctx.rows + 3;
  const n130_value = n129_value === 0 ? 0 : n128_value - n129_value * Math.floor(n128_value / n129_value);
  const n131_value = ctx.rows - n130_value;
  const n132_value = ctx.cols * 0.88;
  const n133_value = n6_value * 1.6;
  const n134_value = Math.sin(n133_value);
  const n135_value = n134_value * 1.5;
  const n136_value = n132_value + n135_value;
  const n138_char = glyphAt(n138_rows, cell.x - Math.floor(finite(n136_value)), cell.y - Math.floor(finite(n131_value)));
  const n138_mask = n138_char === " " ? 0 : 1;
  const n139_value = ctx.rows - 14;
  const n140_value = ctx.rows - cell.y;
  const n141_value = 14 === 0 ? 0 : n140_value / 14;
  const n142_value = cell.y * 0.5;
  const n143_value = n6_value * 1.1;
  const n144_value = n142_value + n143_value;
  const n145_value = Math.sin(n144_value);
  const n146_value = n145_value * ctx.params["sway"];
  const n147_value = n146_value * n141_value;
  const n148_value = ctx.cols * 0.1;
  const n149_value = n148_value + n147_value;
  const n150_value = gradient(finite(n141_value), n150_positions, n150_colors);
  const n151_char = glyphAt(n151_rows, cell.x - Math.floor(finite(n149_value)), cell.y - Math.floor(finite(n139_value)));
  const n151_mask = n151_char === " " ? 0 : 1;
  const n152_value = ctx.rows - 10;
  const n153_value = ctx.rows - cell.y;
  const n154_value = 10 === 0 ? 0 : n153_value / 10;
  const n155_value = cell.y * 0.7;
  const n156_value = n6_value * 1.4;
  const n157_value = n155_value + n156_value;
  const n158_value = n157_value + 2;
  const n159_value = Math.sin(n158_value);
  const n160_value = n159_value * ctx.params["sway"];
  const n161_value = n160_value * n154_value;
  const n162_value = ctx.cols * 0.36;
  const n163_value = n162_value + n161_value;
  const n164_value = gradient(finite(n154_value), n164_positions, n164_colors);
  const n165_char = glyphAt(n165_rows, cell.x - Math.floor(finite(n163_value)), cell.y - Math.floor(finite(n152_value)));
  const n165_mask = n165_char === " " ? 0 : 1;
  const n166_value = ctx.rows - 16;
  const n167_value = ctx.rows - cell.y;
  const n168_value = 16 === 0 ? 0 : n167_value / 16;
  const n169_value = cell.y * 0.45;
  const n170_value = n6_value * 0.9;
  const n171_value = n169_value + n170_value;
  const n172_value = n171_value + 4;
  const n173_value = Math.sin(n172_value);
  const n174_value = n173_value * ctx.params["sway"];
  const n175_value = n174_value * n168_value;
  const n176_value = ctx.cols * 0.8;
  const n177_value = n176_value + n175_value;
  const n178_value = gradient(finite(n168_value), n178_positions, n178_colors);
  const n179_char = glyphAt(n179_rows, cell.x - Math.floor(finite(n177_value)), cell.y - Math.floor(finite(n166_value)));
  const n179_mask = n179_char === " " ? 0 : 1;
  const n180_value = n179_mask >= 0.5 ? n179_char : n16_value;
  const n181_value = n179_mask >= 0.5 ? n178_value : n17_value;
  const n182_value = n165_mask >= 0.5 ? n165_char : n180_value;
  const n183_value = n165_mask >= 0.5 ? n164_value : n181_value;
  const n184_value = n151_mask >= 0.5 ? n151_char : n182_value;
  const n185_value = n151_mask >= 0.5 ? n150_value : n183_value;
  const n186_value = n138_mask >= 0.5 ? n138_char : n184_value;
  const n187_value = n138_mask >= 0.5 ? 0xcdeeff : n185_value;
  const n188_value = n126_mask >= 0.5 ? n126_char : n186_value;
  const n189_value = n126_mask >= 0.5 ? 0xcdeeff : n187_value;
  const n190_value = n114_mask >= 0.5 ? n114_char : n188_value;
  const n191_value = n114_mask >= 0.5 ? 0xcdeeff : n189_value;
  const n192_value = n102_mask >= 0.5 ? n102_char : n190_value;
  const n193_value = n102_mask >= 0.5 ? 0xcdeeff : n191_value;
  const n194_value = n90_mask >= 0.5 ? n90_char : n192_value;
  const n195_value = n90_mask >= 0.5 ? 0x55efc4 : n193_value;
  const n196_value = n87_mask >= 0.5 ? n87_char : n194_value;
  const n197_value = n87_mask >= 0.5 ? 0x55efc4 : n195_value;
  const n198_value = n84_mask >= 0.5 ? n84_char : n196_value;
  const n199_value = n84_mask >= 0.5 ? 0x55efc4 : n197_value;
  const n200_value = n73_mask >= 0.5 ? n73_char : n198_value;
  const n201_value = n73_mask >= 0.5 ? 0xa29bfe : n199_value;
  const n202_value = n60_mask >= 0.5 ? n60_char : n200_value;
  const n203_value = n60_mask >= 0.5 ? 0xffe66d : n201_value;
  const n204_value = n48_mask >= 0.5 ? n48_char : n202_value;
  const n205_value = n48_mask >= 0.5 ? 0xff6b9d : n203_value;
  const n206_value = n35_mask >= 0.5 ? n35_char : n204_value;
  const n207_value = n35_mask >= 0.5 ? ctx.params["fish"] : n205_value;
  const n208_value = n34_mask >= 0.5 ? n34_char : n206_value;
  const n209_value = n34_mask >= 0.5 ? 0xffd59a : n207_value;
  const n210_value = n32_mask >= 0.5 ? n32_char : n208_value;
  const n211_value = n32_mask >= 0.5 ? 0xffffff : n209_value;
  return { char: n210_value, fg: n211_value, bg: n18_value };
}
