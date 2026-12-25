function finite(x) {
  return Number.isFinite(x) ? x : 0;
}

function remap(x, inMin, inMax, outMin, outMax) {
  if (inMin === inMax) return outMin;
  return outMin + ((x - inMin) * (outMax - outMin)) / (inMax - inMin);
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

const n7_chars = [" ", ".", ":", "-", "=", "+", "*", "#", "%", "@"];
const n8_positions = [0, 1];
const n8_colors = [0x13304a, 0x7fd4ff];

export function main(cell, ctx) {
  const n3_value = ctx.time * ctx.params["speed"];
  const n4_value = cell.u + n3_value;
  const n5_value = Math.sin(n4_value);
  const n6_value = remap(n5_value, (-1), 1, 0, 1);
  const n7_value = n7_chars[Math.round(Math.min(Math.max(finite(n6_value), 0), 1) * 9)];
  const n8_value = gradient(finite(n6_value), n8_positions, n8_colors);
  return { char: n7_value, fg: n8_value };
}
