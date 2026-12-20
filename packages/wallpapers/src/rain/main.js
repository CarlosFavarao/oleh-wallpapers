const TRAIL = 8;

export function setup(ctx) {
  return {
    heads: Array.from({ length: ctx.cols }, () => ctx.random() * ctx.rows),
    speeds: Array.from({ length: ctx.cols }, () => 10 + ctx.random() * 20),
  };
}

export function frame(ctx, state, grid) {
  const r = (ctx.params.tint >> 16) & 255;
  const g = (ctx.params.tint >> 8) & 255;
  const b = ctx.params.tint & 255;

  for (let x = 0; x < ctx.cols; x++) {
    state.heads[x] += state.speeds[x] * ctx.params.speed * ctx.dt;
    if (state.heads[x] - TRAIL > ctx.rows) state.heads[x] = 0;

    const head = Math.floor(state.heads[x]);
    for (let i = 0; i < TRAIL; i++) {
      const fade = 1 - i / TRAIL;
      grid.set(x, head - i, i === 0 ? "│" : "╎", ctx.rgb(r * fade, g * fade, b * fade));
    }
  }
}
