import { expect, test } from "vitest";
import { isFullscreenShortcut, type KeyPress } from "./fullscreen-key";

const PLAIN: KeyPress = {
  key: "f",
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  repeat: false,
  target: { tagName: "BODY", isContentEditable: false, isTextbox: false },
};

test("plain f on the page toggles fullscreen", () => {
  expect(isFullscreenShortcut(PLAIN)).toBe(true);
  expect(isFullscreenShortcut({ ...PLAIN, key: "F" })).toBe(true);
});

test.each(["INPUT", "TEXTAREA", "SELECT"])("typing in a %s does not", (tagName) => {
  expect(
    isFullscreenShortcut({
      ...PLAIN,
      target: { tagName, isContentEditable: false, isTextbox: false },
    }),
  ).toBe(false);
});

test("typing in an editable element does not", () => {
  expect(
    isFullscreenShortcut({
      ...PLAIN,
      target: { tagName: "DIV", isContentEditable: true, isTextbox: false },
    }),
  ).toBe(false);
});

test("typing in a custom textbox such as the code editor does not", () => {
  expect(
    isFullscreenShortcut({
      ...PLAIN,
      target: { tagName: "DIV", isContentEditable: false, isTextbox: true },
    }),
  ).toBe(false);
});

test("browser shortcuts and other keys do not", () => {
  expect(isFullscreenShortcut({ ...PLAIN, ctrlKey: true })).toBe(false);
  expect(isFullscreenShortcut({ ...PLAIN, metaKey: true })).toBe(false);
  expect(isFullscreenShortcut({ ...PLAIN, altKey: true })).toBe(false);
  expect(isFullscreenShortcut({ ...PLAIN, repeat: true })).toBe(false);
  expect(isFullscreenShortcut({ ...PLAIN, key: "g" })).toBe(false);
});
