export function setup(ctx) {
  return { x: ctx.cols / 2, y: ctx.rows / 2, dx: 1, dy: 0.5 };
}

export function frame(ctx, state, grid) {
  const step = ctx.params.speed * ctx.dt * 20;
  const maxX = ctx.cols - 1;
  const maxY = ctx.rows - 1;

  state.x = Math.min(Math.max(state.x + state.dx * step, 0), maxX);
  state.y = Math.min(Math.max(state.y + state.dy * step, 0), maxY);
  if (state.x <= 0) state.dx = Math.abs(state.dx);
  if (state.x >= maxX) state.dx = -Math.abs(state.dx);
  if (state.y <= 0) state.dy = Math.abs(state.dy);
  if (state.y >= maxY) state.dy = -Math.abs(state.dy);

  grid.set(state.x, state.y, "@", ctx.hsl(ctx.time * 60, 0.8, 0.6));
}
