import { expect, test } from "vitest";
import { type PlacementBox, placeNode } from "./node-placement";

const SIZE = { width: 184, height: 80 };
const GAP = 16;
const VISIBLE: PlacementBox = { x: 0, y: 0, width: 1000, height: 600 };
const CENTER = { x: 500, y: 300 };

function box(position: { x: number; y: number }): PlacementBox {
  return { ...position, ...SIZE };
}

test("takes the center when it is free", () => {
  expect(placeNode(CENTER, SIZE, [], VISIBLE, GAP)).toEqual({ x: 408, y: 260 });
});

test("moves aside inside the visible area when the center is taken", () => {
  const position = placeNode(CENTER, SIZE, [box({ x: 408, y: 260 })], VISIBLE, GAP);
  const placed = box(position);
  expect(placed.x).toBeGreaterThanOrEqual(0);
  expect(placed.y).toBeGreaterThanOrEqual(0);
  expect(placed.x + placed.width).toBeLessThanOrEqual(1000);
  expect(placed.y + placed.height).toBeLessThanOrEqual(600);
  expect(Math.abs(position.x - 408) + Math.abs(position.y - 260)).toBeGreaterThan(0);
});

test("never overlaps a taken box and stays visible while room remains", () => {
  const taken: PlacementBox[] = [];
  for (let n = 0; n < 12; n++) {
    const position = placeNode(CENTER, SIZE, taken, VISIBLE, GAP);
    const placed = box(position);
    expect(placed.x).toBeGreaterThanOrEqual(0);
    expect(placed.x + placed.width).toBeLessThanOrEqual(1000);
    expect(placed.y).toBeGreaterThanOrEqual(0);
    expect(placed.y + placed.height).toBeLessThanOrEqual(600);
    for (const other of taken) {
      const apart =
        placed.x >= other.x + other.width ||
        other.x >= placed.x + placed.width ||
        placed.y >= other.y + other.height ||
        other.y >= placed.y + placed.height;
      expect(apart).toBe(true);
    }
    taken.push(placed);
  }
});

test("leaves the view only when nothing visible is free", () => {
  const tiny: PlacementBox = { x: 400, y: 250, width: 200, height: 100 };
  const taken = [box({ x: 408, y: 260 })];
  const position = placeNode(CENTER, SIZE, taken, tiny, GAP);
  expect(position).toEqual({ x: 408, y: 356 });
});
