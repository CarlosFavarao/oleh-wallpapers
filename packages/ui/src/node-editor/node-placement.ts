export type PlacementBox = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

export type Point = { readonly x: number; readonly y: number };

const SCAN_STEP = 16;

function overlaps(a: PlacementBox, b: PlacementBox, gap: number): boolean {
  return (
    a.x < b.x + b.width + gap &&
    a.x + a.width + gap > b.x &&
    a.y < b.y + b.height + gap &&
    a.y + a.height + gap > b.y
  );
}

function fits(box: PlacementBox, area: PlacementBox): boolean {
  return (
    box.x >= area.x &&
    box.y >= area.y &&
    box.x + box.width <= area.x + area.width &&
    box.y + box.height <= area.y + area.height
  );
}

function pushedBelow(
  start: Point,
  size: { width: number; height: number },
  taken: readonly PlacementBox[],
  gap: number,
): Point {
  const position = { ...start };
  for (let attempt = 0; attempt <= taken.length; attempt++) {
    const hit = taken.find((box) => overlaps({ ...position, ...size }, box, gap));
    if (!hit) break;
    position.y = Math.round(hit.y + hit.height + gap);
  }
  return position;
}

export function placeNode(
  center: Point,
  size: { width: number; height: number },
  taken: readonly PlacementBox[],
  visible: PlacementBox,
  gap: number,
): Point {
  const start = {
    x: Math.round(center.x - size.width / 2),
    y: Math.round(center.y - size.height / 2),
  };
  const candidates: Point[] = [start];
  const lastX = visible.x + visible.width - size.width;
  const lastY = visible.y + visible.height - size.height;
  for (let x = Math.ceil(visible.x); x <= lastX; x += SCAN_STEP) {
    for (let y = Math.ceil(visible.y); y <= lastY; y += SCAN_STEP) candidates.push({ x, y });
  }
  const distance = (point: Point) => Math.hypot(point.x - start.x, point.y - start.y);
  candidates.sort((a, b) => distance(a) - distance(b));
  for (const candidate of candidates) {
    const box = { ...candidate, ...size };
    if (!fits(box, visible)) continue;
    if (!taken.some((other) => overlaps(box, other, gap))) return candidate;
  }
  return pushedBelow(start, size, taken, gap);
}
