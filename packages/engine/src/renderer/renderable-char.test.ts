import { describe, expect, it } from "vitest";
import { renderableChar } from "./renderable-char";

const code = (text: string) => text.codePointAt(0) ?? -1;

describe("renderableChar", () => {
  it.each([
    ["ASCII letter", "A"],
    ["ASCII punctuation", "~"],
    ["space", " "],
    ["box drawing", "│"],
    ["block element", "█"],
    ["shade", "▒"],
    ["braille", "⣿"],
    ["latin accent", "é"],
    ["half-width katakana", "ｱ"],
  ])("keeps %s", (_name, text) => {
    expect(renderableChar(code(text))).toBe(code(text));
  });

  it.each([
    ["CJK ideograph", "漢"],
    ["hiragana", "あ"],
    ["katakana", "カ"],
    ["yi syllable", "\ua000"],
    ["hangul syllable", "한"],
    ["hangul jamo", "ᄀ"],
    ["full-width letter", "Ａ"],
    ["full-width comma", "，"],
    ["CJK punctuation", "。"],
    ["ideographic description", "\u2ff0"],
    ["vertical form", "\ufe10"],
    ["small form variant", "\ufe50"],
    ["emoji presentation", "⌚"],
    ["emoji outside the BMP", "😀"],
  ])("replaces %s with a question mark", (_name, text) => {
    expect(renderableChar(code(text))).toBe(0x3f);
  });

  it("replaces anything above the BMP", () => {
    expect(renderableChar(0x10000)).toBe(0x3f);
    expect(renderableChar(0x10ffff)).toBe(0x3f);
    expect(renderableChar(0xffffffff)).toBe(0x3f);
  });

  it("replaces surrogates", () => {
    expect(renderableChar(0xd800)).toBe(0x3f);
    expect(renderableChar(0xdfff)).toBe(0x3f);
  });

  it("turns control characters and zero into a space", () => {
    for (const control of [0, 9, 10, 0x1f, 0x7f, 0x85, 0x9f]) {
      expect(renderableChar(control)).toBe(0x20);
    }
  });

  it("keeps the character just after the C1 controls", () => {
    expect(renderableChar(0xa0)).toBe(0xa0);
  });
});
