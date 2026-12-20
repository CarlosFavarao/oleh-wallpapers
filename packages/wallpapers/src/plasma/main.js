const RAMP = " .:-=+*#%@";

export function main(cell, ctx) {
  const t = ctx.time * ctx.params.speed;
  const s = ctx.params.scale;
  const x = cell.x * s;
  const y = (cell.y * s) / ctx.aspect;
  const v = Math.sin(x + t) + Math.sin(y - t * 0.7) + Math.sin((x + y) * 0.5 + t * 0.5);
  const n = (v + 3) / 6;
  return {
    char: RAMP[Math.round(n * (RAMP.length - 1))],
    fg: ctx.hsl(200 + n * 160, 0.7, 0.3 + n * 0.4),
  };
}
