import type { KeyboardEvent } from "react";

const HORIZONTAL_BACKWARD = ["ArrowLeft"];
const HORIZONTAL_FORWARD = ["ArrowRight"];
const BOTH_BACKWARD = ["ArrowLeft", "ArrowUp"];
const BOTH_FORWARD = ["ArrowRight", "ArrowDown"];

export type Arrows = "horizontal" | "all";

export function tabbableValue<T extends string>(values: readonly T[], current: T): T | undefined {
  return values.includes(current) ? current : values[0];
}

function nextIndex(
  key: string,
  current: number,
  count: number,
  arrows: Arrows,
): number | undefined {
  const backward = arrows === "all" ? BOTH_BACKWARD : HORIZONTAL_BACKWARD;
  const forward = arrows === "all" ? BOTH_FORWARD : HORIZONTAL_FORWARD;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (backward.includes(key)) return (current - 1 + count) % count;
  if (forward.includes(key)) return (current + 1) % count;
  return undefined;
}

export function moveSelection<T extends string>(
  event: KeyboardEvent<HTMLElement>,
  values: readonly T[],
  current: T,
  arrows: Arrows,
  select: (value: T) => void,
  elementId: (value: T) => string,
): void {
  const from = Math.max(values.indexOf(current), 0);
  const target = nextIndex(event.key, from, values.length, arrows);
  const next = target === undefined ? undefined : values[target];
  if (next === undefined) return;
  event.preventDefault();
  select(next);
  event.currentTarget.ownerDocument.getElementById(elementId(next))?.focus();
}
