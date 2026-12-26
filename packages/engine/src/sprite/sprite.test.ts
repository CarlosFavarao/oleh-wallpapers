import { assert, describe, expect, it } from "vitest";
import { encodeSprite, parseSprite } from "./sprite";

const SPEC_EXAMPLE = {
  spriteVersion: 1,
  width: 4,
  height: 2,
  chars: ["><> ", " ~~ "],
  fg: ["ff9f43ff9f43ff9f43------", "------7fd4ff7fd4ff------"],
  bg: ["------------------------", "------------------------"],
};

function rejection(json: unknown, name = "fish") {
  const result = parseSprite(name, json);
  assert(!result.ok, "expected the sprite to be rejected");
  return result.error;
}

function withField(field: string, value: unknown) {
  return { ...SPEC_EXAMPLE, [field]: value };
}

describe("parseSprite", () => {
  it("decodes the spec example", () => {
    const result = parseSprite("fish", SPEC_EXAMPLE);
    assert(result.ok, "the spec example should parse");
    const sprite = result.value;
    expect(sprite.name).toBe("fish");
    expect([sprite.width, sprite.height]).toEqual([4, 2]);
    expect(sprite.chars).toBeInstanceOf(Uint32Array);
    expect(Array.from(sprite.chars)).toEqual([..."><>  ~~ "].map((c) => c.codePointAt(0)));
    expect(sprite.fg).toBeInstanceOf(Int32Array);
    expect(Array.from(sprite.fg)).toEqual([
      0xff9f43, 0xff9f43, 0xff9f43, -1, -1, 0x7fd4ff, 0x7fd4ff, -1,
    ]);
    expect(Array.from(sprite.bg)).toEqual(new Array(8).fill(-1));
  });

  it("treats a missing bg as all transparent", () => {
    const { bg: _bg, ...withoutBg } = SPEC_EXAMPLE;
    const result = parseSprite("fish", withoutBg);
    assert(result.ok, "bg is optional");
    expect(Array.from(result.value.bg)).toEqual(new Array(8).fill(-1));
  });

  it("accepts upper and lower case hex colors", () => {
    const result = parseSprite("fish", {
      ...SPEC_EXAMPLE,
      fg: ["FFaaBB------------------", SPEC_EXAMPLE.fg[1]],
    });
    assert(result.ok, "case does not matter");
    expect(result.value.fg[0]).toBe(0xffaabb);
  });

  it("counts code points, not UTF-16 units", () => {
    const result = parseSprite("blocks", {
      spriteVersion: 1,
      width: 2,
      height: 1,
      chars: ["▀▄"],
      fg: ["ffffff000000"],
    });
    assert(result.ok, "BMP characters are one cell each");
    expect(Array.from(result.value.chars)).toEqual([0x2580, 0x2584]);
  });

  it("rejects a non-object file", () => {
    expect(rejection("nope")[0]?.file).toBe("sprites/fish.json");
  });

  it("rejects a missing or wrong spriteVersion", () => {
    const { spriteVersion: _v, ...missing } = SPEC_EXAMPLE;
    expect(rejection(missing)).toEqual([expect.objectContaining({ path: "spriteVersion" })]);
    expect(rejection(withField("spriteVersion", 2))).toEqual([
      { file: "sprites/fish.json", path: "spriteVersion", message: "must be 1" },
    ]);
  });

  it.each([
    ["width", 0],
    ["width", 401],
    ["width", 2.5],
    ["width", "4"],
    ["height", 0],
    ["height", 201],
  ])("rejects %s = %j", (field, value) => {
    expect(rejection(withField(field, value))[0]).toMatchObject({
      file: "sprites/fish.json",
      path: field,
    });
  });

  it("accepts the largest sprite", () => {
    const result = parseSprite("big", {
      spriteVersion: 1,
      width: 400,
      height: 200,
      chars: Array(200).fill("x".repeat(400)),
      fg: Array(200).fill("------".repeat(400)),
    });
    expect(result.ok).toBe(true);
  });

  it("rejects the wrong number of char rows", () => {
    expect(rejection(withField("chars", ["><> "]))).toEqual([
      { file: "sprites/fish.json", path: "chars", message: "must have 2 rows, got 1" },
    ]);
  });

  it("rejects a char row of the wrong width", () => {
    expect(rejection(withField("chars", ["><> ", " ~~"]))).toEqual([
      {
        file: "sprites/fish.json",
        path: "chars.1",
        message: "must have 4 characters, got 3",
      },
    ]);
  });

  it.each([
    ["a control character", "\t"],
    ["a wide character", "\u4e2d"],
    ["a character outside the BMP", "\u{1f600}"],
    ["a lone surrogate", "\ud800"],
  ])("rejects %s in chars", (_label, char) => {
    expect(rejection(withField("chars", ["><> ", ` ~${char} `]))[0]).toMatchObject({
      path: expect.stringMatching(/^chars\.1\./),
    });
  });

  it("rejects the wrong number of fg rows and a bad row length", () => {
    expect(rejection(withField("fg", [SPEC_EXAMPLE.fg[0]]))[0]).toMatchObject({
      path: "fg",
      message: "must have 2 rows, got 1",
    });
    expect(rejection(withField("fg", [SPEC_EXAMPLE.fg[0], "------"]))[0]).toMatchObject({
      path: "fg.1",
    });
  });

  it("rejects a color that is neither hex nor ------", () => {
    expect(rejection(withField("fg", [SPEC_EXAMPLE.fg[0], "------zzzzzz------------"]))).toEqual([
      {
        file: "sprites/fish.json",
        path: "fg.1.1",
        message: '"zzzzzz" must be an RRGGBB color or ------',
      },
    ]);
    expect(
      rejection(withField("bg", ["-----f------------------", SPEC_EXAMPLE.bg[1]]))[0],
    ).toMatchObject({
      path: "bg.0.0",
    });
  });

  it("rejects bg with the wrong number of rows", () => {
    expect(rejection(withField("bg", ["------------------------"]))[0]).toMatchObject({
      path: "bg",
    });
  });

  it("rejects missing fg and chars", () => {
    const { fg: _fg, ...noFg } = SPEC_EXAMPLE;
    const { chars: _chars, ...noChars } = SPEC_EXAMPLE;
    expect(rejection(noFg)[0]?.path).toBe("fg");
    expect(rejection(noChars)[0]?.path).toBe("chars");
  });

  it("rejects extra keys", () => {
    expect(rejection(withField("extra", 1))).toEqual([
      { file: "sprites/fish.json", path: "", message: "has unknown keys: extra" },
    ]);
  });

  it.each(["Fish", "-fish", "fish_1", "", "a".repeat(33), "fish.json"])(
    "rejects the name %j",
    (name) => {
      expect(rejection(SPEC_EXAMPLE, name)[0]?.message).toMatch(/name must match/);
    },
  );

  it("accepts a name of 32 characters", () => {
    expect(parseSprite("a".repeat(32), SPEC_EXAMPLE).ok).toBe(true);
  });
});

describe("encodeSprite", () => {
  it("returns the canonical file for the spec example", () => {
    const result = parseSprite("fish", SPEC_EXAMPLE);
    assert(result.ok, "the spec example should parse");
    expect(encodeSprite(result.value)).toEqual({
      ...SPEC_EXAMPLE,
      bg: undefined,
    });
    expect("bg" in encodeSprite(result.value)).toBe(false);
  });

  it("keeps bg when any cell has one, in lower case hex", () => {
    const file = {
      ...SPEC_EXAMPLE,
      bg: ["------------------------", "------00AA11------------"],
    };
    const result = parseSprite("fish", file);
    assert(result.ok, "should parse");
    const encoded = encodeSprite(result.value);
    expect(encoded.bg?.[1]).toBe("------00aa11------------");
  });

  it("round-trips through parseSprite", () => {
    const first = parseSprite("fish", {
      ...SPEC_EXAMPLE,
      bg: ["000001------------------", SPEC_EXAMPLE.bg[1]],
    });
    assert(first.ok, "should parse");
    const second = parseSprite("fish", encodeSprite(first.value));
    assert(second.ok, "the encoded file should parse");
    expect(second.value).toEqual(first.value);
  });
});
