import { describe, expect, it } from "vitest";
import { wallpaperLanguage } from "./wallpaper-language";

const BASE = {
  keywords: ["if"],
  tokenizer: { root: [[/x/, "a"]], common: [[/y/, "b"]] },
} as never;

describe("wallpaperLanguage", () => {
  it("puts the api objects and function calls before the base rules", () => {
    const language = wallpaperLanguage(BASE);
    const [memberCall, member, apiObjects, calls, base] = language.tokenizer.common as [
      [RegExp, string[]],
      [RegExp, string[]],
      [RegExp, string],
      [RegExp, unknown],
      [RegExp, string],
    ];
    expect(apiObjects[1]).toBe("type.identifier");
    expect(apiObjects[0].test("ctx")).toBe(true);
    expect(apiObjects[0].test("context")).toBe(false);
    expect(calls[0].exec("hsl (1)")?.[0]).toBe("hsl");
    expect(base[1]).toBe("b");
    expect(memberCall[1]).toEqual(["delimiter", "function"]);
    expect(memberCall[0].test(".hsl(1)")).toBe(true);
    expect(memberCall[0].test(".time")).toBe(false);
    expect(member[1]).toEqual(["delimiter", "identifier"]);
    expect(member[0].exec(".ctx")?.[2]).toBe("ctx");
  });

  it("keeps the other states and leaves the base untouched", () => {
    const language = wallpaperLanguage(BASE);
    expect(language.tokenizer.root).toBe((BASE as { tokenizer: { root: unknown } }).tokenizer.root);
    expect((BASE as { tokenizer: { common: unknown[] } }).tokenizer.common).toHaveLength(1);
  });
});
