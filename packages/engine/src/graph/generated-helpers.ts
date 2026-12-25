export type HelperName =
  "finite" | "power" | "smoothstep" | "remap" | "distance" | "mixColor" | "gradient";

type Helper = { readonly requires: readonly HelperName[]; readonly source: string };

const HELPERS: { readonly [N in HelperName]: Helper } = {
  finite: {
    requires: [],
    source: `function finite(x) {
  return Number.isFinite(x) ? x : 0;
}`,
  },
  power: {
    requires: [],
    source: `function power(a, b) {
  const result = a ** b;
  return Number.isFinite(result) ? result : 0;
}`,
  },
  smoothstep: {
    requires: [],
    source: `function smoothstep(edge0, edge1, x) {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = Math.min(Math.max((x - edge0) / (edge1 - edge0), 0), 1);
  return t * t * (3 - 2 * t);
}`,
  },
  remap: {
    requires: [],
    source: `function remap(x, inMin, inMax, outMin, outMax) {
  if (inMin === inMax) return outMin;
  return outMin + ((x - inMin) * (outMax - outMin)) / (inMax - inMin);
}`,
  },
  distance: {
    requires: [],
    source: `function distance(x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  return Math.sqrt(dx * dx + dy * dy);
}`,
  },
  mixColor: {
    requires: [],
    source: `function mixColor(a, b, t) {
  const amount = Math.min(Math.max(t, 0), 1);
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const r = Math.round(ar + (((b >> 16) & 255) - ar) * amount);
  const g = Math.round(ag + (((b >> 8) & 255) - ag) * amount);
  const bl = Math.round(ab + ((b & 255) - ab) * amount);
  return (r << 16) | (g << 8) | bl;
}`,
  },
  gradient: {
    requires: ["mixColor"],
    source: `function gradient(t, positions, colors) {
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
}`,
  },
};

const HELPER_ORDER: readonly HelperName[] = [
  "finite",
  "power",
  "smoothstep",
  "remap",
  "distance",
  "mixColor",
  "gradient",
];

export function renderHelpers(used: ReadonlySet<HelperName>): string[] {
  const needed = new Set<HelperName>();
  const add = (name: HelperName) => {
    needed.add(name);
    for (const dependency of HELPERS[name].requires) add(dependency);
  };
  for (const name of used) add(name);
  return HELPER_ORDER.filter((name) => needed.has(name)).map((name) => HELPERS[name].source);
}
