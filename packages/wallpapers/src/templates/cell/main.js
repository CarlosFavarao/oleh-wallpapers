const RAMP = " .:-=+*#%@";

export function main(cell, ctx) {
  const wave = Math.sin(cell.x * 0.2 + cell.y * 0.3 + ctx.time * ctx.params.speed);
  const level = (wave + 1) / 2;
  return {
    char: RAMP[Math.round(level * (RAMP.length - 1))],
    fg: ctx.hsl(180 + level * 120, 0.7, 0.6),
  };
}
