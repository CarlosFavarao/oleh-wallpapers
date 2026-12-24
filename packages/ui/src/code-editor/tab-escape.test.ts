import { expect, it } from "vitest";
import { isToggleShortcut, type TabPress, tabHint } from "./tab-escape";

function press(init: Partial<TabPress>): TabPress {
  return {
    key: "m",
    code: "KeyM",
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    isComposing: false,
    getModifierState: () => false,
    ...init,
  };
}

it("toggles on Ctrl+M, or Ctrl+Shift+M on a Mac", () => {
  expect(isToggleShortcut(press({ ctrlKey: true }), false)).toBe(true);
  expect(isToggleShortcut(press({ ctrlKey: true, shiftKey: true }), false)).toBe(false);
  expect(isToggleShortcut(press({ ctrlKey: true, shiftKey: true }), true)).toBe(true);
  expect(isToggleShortcut(press({ ctrlKey: true }), true)).toBe(false);
  expect(isToggleShortcut(press({}), false)).toBe(false);
});

it("names the shortcut for the platform in the hint", () => {
  expect(tabHint("leaves", false)).toContain("Ctrl+M");
  expect(tabHint("indents", true)).toContain("Ctrl+Shift+M");
});
