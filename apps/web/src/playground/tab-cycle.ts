export function wrapTarget<T>(items: readonly T[], active: unknown, backwards: boolean): T | null {
  const first = items[0];
  const last = items[items.length - 1];
  if (first === undefined || last === undefined) return null;
  const index = items.findIndex((item) => item === active);
  if (backwards) return index <= 0 ? last : null;
  return index === -1 || index === items.length - 1 ? first : null;
}
