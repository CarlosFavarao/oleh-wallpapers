import { describe, expect, it } from "vitest";
import { fromTypedOffset, toTypedOffset, typedSource } from "./typed-source";

const CODE = `const RAMP = " .:";

export function main(cell, ctx) {
  return RAMP[0];
}

export const setup = (ctx) => ({});
`;

describe("typedSource", () => {
  it("annotates each wallpaper export without adding lines", () => {
    const { source } = typedSource(CODE);
    expect(source).toContain("/** @type {WallpaperMain} */ export function main(cell, ctx)");
    expect(source).toContain("/** @type {WallpaperSetup} */ export const setup = ");
    expect(source.split("\n")).toHaveLength(CODE.split("\n").length);
  });

  it("leaves code without wallpaper exports untouched", () => {
    const text = "export function helper(a) { return a; }\n";
    const result = typedSource(text);
    expect(result.source).toBe(text);
    expect(result.insertions).toEqual([]);
  });

  it("keeps the original text recoverable", () => {
    const { source, insertions } = typedSource(CODE);
    let rebuilt = source;
    for (const { at, length } of [...insertions].reverse()) {
      const start = toTypedOffset(insertions, at) - length;
      rebuilt = rebuilt.slice(0, start) + rebuilt.slice(start + length);
    }
    expect(rebuilt).toBe(CODE);
  });
});

describe("typedSource outside code", () => {
  const EXPORT = "export function main(cell, ctx) {}";

  it("skips exports inside block comments", () => {
    const text = `/*\n${EXPORT}\n*/\n`;
    expect(typedSource(text).source).toBe(text);
  });

  it("skips exports inside line comments", () => {
    const text = `// ${EXPORT}\n`;
    expect(typedSource(text).source).toBe(text);
  });

  it("skips exports inside template literals", () => {
    const text = `const code = \`\n${EXPORT}\n\`;\n`;
    expect(typedSource(text).source).toBe(text);
  });

  it("skips exports inside strings spanning lines with continuations", () => {
    const text = `const code = "a\\\n${EXPORT}";\n`;
    expect(typedSource(text).source).toBe(text);
  });

  it("annotates an export that follows a closed comment, string and template", () => {
    const text = `/* c */\nconst a = "x";\nconst b = \`\${1}\`;\n${EXPORT}\n`;
    expect(typedSource(text).source).toContain("/** @type {WallpaperMain} */ export function main");
  });

  it("annotates async functions and var declarations", () => {
    const { source } = typedSource(
      "export async function frame(ctx) {}\nexport var setup = () => 1;\n",
    );
    expect(source).toContain("/** @type {WallpaperFrame} */ export async function frame");
    expect(source).toContain("/** @type {WallpaperSetup} */ export var setup");
  });
});

describe("typedSource with regex literals", () => {
  const EXPORT = "export function main(cell, ctx) {}";
  const cases: [string, string][] = [
    ["a double quote", 'const a = /"/;'],
    ["a single quote", "const a = /'/;"],
    ["a backtick", "const a = /`/;"],
    ["quotes inside a class", "const a = /[\"'`]/;"],
    ["an escaped comment opener", "const a = /\\/*/;"],
    ["a regex after return", 'function f() { return /"/.test(x); }'],
    ["a regex with flags in a call", "x.match(/'/g);"],
  ];

  it.each(cases)("still annotates the export after %s", (_name, line) => {
    const { source } = typedSource(`${line}\n${EXPORT}\n`);
    expect(source).toContain("/** @type {WallpaperMain} */ export function main");
  });

  it("keeps treating a slash after a value as division", () => {
    const { source } = typedSource(`const a = b / c; const d = e / f;\n${EXPORT}\n`);
    expect(source).toContain("/** @type {WallpaperMain} */ export function main");
  });

  it("stops an unterminated string at the end of its line", () => {
    const { source } = typedSource(`const a = "oops;\n${EXPORT}\n`);
    expect(source).toContain("/** @type {WallpaperMain} */ export function main");
  });
});

describe("offset mapping", () => {
  it("maps an offset after an annotation to the shifted position", () => {
    const { source, insertions } = typedSource(CODE);
    const original = CODE.indexOf("return RAMP");
    const mapped = toTypedOffset(insertions, original);
    expect(source.slice(mapped, mapped + 11)).toBe("return RAMP");
  });

  it("round-trips every offset of the original text", () => {
    const { insertions } = typedSource(CODE);
    for (let offset = 0; offset <= CODE.length; offset += 1) {
      expect(fromTypedOffset(insertions, toTypedOffset(insertions, offset))).toBe(offset);
    }
  });

  it("maps an offset inside an annotation to its insertion point", () => {
    const { insertions } = typedSource(CODE);
    const first = insertions[0];
    if (!first) throw new Error("expected an insertion");
    expect(fromTypedOffset(insertions, first.at + 3)).toBe(first.at);
  });
});
