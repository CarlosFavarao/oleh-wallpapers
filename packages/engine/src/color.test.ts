import { describe, expect, it } from "vitest";
import { parseHexColor } from "./color";

describe("parseHexColor", () => {
  it("parses #rrggbb", () => {
    expect(parseHexColor("#7fd4ff")).toBe(0x7fd4ff);
    expect(parseHexColor("#000000")).toBe(0);
  });

  it("expands #rgb", () => {
    expect(parseHexColor("#fa0")).toBe(0xffaa00);
  });

  it("accepts upper and lower case", () => {
    expect(parseHexColor("#ABCDEF")).toBe(0xabcdef);
    expect(parseHexColor("#AbC")).toBe(0xaabbcc);
  });

  it.each(["", "fff", "#ff", "#ffff", "#fffff", "#fffffff", "#ggg", "#12345g", " #fff", "#fff\n"])(
    "rejects %j",
    (text) => {
      expect(parseHexColor(text)).toBeNull();
    },
  );
});
