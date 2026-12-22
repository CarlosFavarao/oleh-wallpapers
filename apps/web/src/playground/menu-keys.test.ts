import { expect, test } from "vitest";
import { nextMenuIndex } from "./menu-keys";

test("arrows move and wrap", () => {
  expect(nextMenuIndex("ArrowDown", 0, 2)).toBe(1);
  expect(nextMenuIndex("ArrowDown", 1, 2)).toBe(0);
  expect(nextMenuIndex("ArrowUp", 0, 2)).toBe(1);
  expect(nextMenuIndex("ArrowUp", 1, 2)).toBe(0);
});

test("Home and End go to the ends", () => {
  expect(nextMenuIndex("Home", 1, 3)).toBe(0);
  expect(nextMenuIndex("End", 0, 3)).toBe(2);
});

test("other keys and empty menus do nothing", () => {
  expect(nextMenuIndex("a", 0, 2)).toBeNull();
  expect(nextMenuIndex("ArrowDown", 0, 0)).toBeNull();
});
