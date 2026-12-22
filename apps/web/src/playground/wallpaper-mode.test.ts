import { expect, test } from "vitest";
import { wallpaperMode } from "./wallpaper-mode";

test.each([
  ["export function main(cell, ctx) {}", "cell"],
  ["export function frame(ctx, state, grid) {}", "grid"],
  ["export async function frame() {}", "grid"],
  ["function main() {}\nexport { main };", "cell"],
  ["const frame = () => {};\nexport { frame as frame };", "grid"],
  ["function main() {}", null],
])("detects the mode of %j", (code, mode) => {
  expect(wallpaperMode(code)).toBe(mode);
});
