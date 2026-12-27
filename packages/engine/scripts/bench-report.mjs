export const BUDGET_MS = 8;
export const BUDGET_SCREEN = "1080p";

export function percentile(sorted, fraction) {
  return sorted[Math.max(0, Math.ceil(fraction * sorted.length) - 1)];
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function summarize(samples) {
  if (samples === null || samples.length === 0) return null;
  const sorted = [...samples].sort((a, b) => a - b);
  return {
    count: sorted.length,
    p50: percentile(sorted, 0.5),
    p95: percentile(sorted, 0.95),
    mean: sorted.reduce((sum, value) => sum + value, 0) / sorted.length,
    max: sorted[sorted.length - 1],
  };
}

export function combineRounds(rounds) {
  if (rounds.length === 0 || rounds.some((round) => round === null)) return null;
  const p95s = rounds.map((round) => round.p95);
  const p95 = median(p95s);
  const p95Min = Math.min(...p95s);
  const p95Max = Math.max(...p95s);
  return {
    p50: median(rounds.map((round) => round.p50)),
    p95,
    p95Min,
    p95Max,
    p95Spread: p95 === 0 ? 0 : (p95Max - p95Min) / p95,
    rounds,
  };
}

export function budgetVerdict(screen, frame) {
  if (screen !== BUDGET_SCREEN) return "-";
  return frame.p95 < BUDGET_MS ? "pass" : "over";
}

const milliseconds = (value) => value.toFixed(2);
const optionalMilliseconds = (stats) => (stats === null ? "n/a" : milliseconds(stats.p95));

const COLUMNS = [
  { title: "wallpaper", cell: (row) => row.wallpaper },
  { title: "kind", cell: (row) => `${row.source} ${row.mode}` },
  { title: "screen", cell: (row) => row.screen },
  { title: "grid", cell: (row) => `${row.grid.cols}x${row.grid.rows}` },
  { title: "font", cell: (row) => String(row.fontSize) },
  { title: "frame p50", cell: (row) => milliseconds(row.frame.p50), numeric: true },
  { title: "frame p95", cell: (row) => milliseconds(row.frame.p95), numeric: true },
  {
    title: "p95 rounds",
    cell: (row) => `${milliseconds(row.frame.p95Min)}-${milliseconds(row.frame.p95Max)}`,
    numeric: true,
  },
  {
    title: "spread",
    cell: (row) => `${Math.round(row.frame.p95Spread * 100)}%`,
    numeric: true,
  },
  { title: "budget", cell: (row) => budgetVerdict(row.screen, row.frame) },
  { title: "draw p95", cell: (row) => optionalMilliseconds(row.draw), numeric: true },
  { title: "gpu p95", cell: (row) => optionalMilliseconds(row.gpu), numeric: true },
  {
    title: "gpu p95 glow",
    cell: (row) => (row.glow === 0 ? "-" : optionalMilliseconds(row.gpuGlow)),
    numeric: true,
  },
];

export function formatTable(rows) {
  const cells = rows.map((row) => COLUMNS.map((column) => column.cell(row)));
  const widths = COLUMNS.map((column, index) =>
    Math.max(column.title.length, ...cells.map((line) => line[index].length)),
  );
  const pad = (text, index) =>
    COLUMNS[index].numeric ? text.padStart(widths[index]) : text.padEnd(widths[index]);
  const lines = [
    COLUMNS.map((column, index) => pad(column.title, index)),
    widths.map((width) => "-".repeat(width)),
    ...cells.map((line) => line.map(pad)),
  ];
  return lines.map((line) => line.join("  ").trimEnd()).join("\n");
}
