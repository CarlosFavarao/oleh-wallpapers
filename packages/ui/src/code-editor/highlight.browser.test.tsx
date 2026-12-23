import plasmaCode from "@oleh-wallpapers/wallpapers/plasma/main.js?raw";
import plasmaManifest from "@oleh-wallpapers/wallpapers/plasma/manifest.json?raw";
import rainCode from "@oleh-wallpapers/wallpapers/rain/main.js?raw";
import rainManifest from "@oleh-wallpapers/wallpapers/rain/manifest.json?raw";
import cellCode from "@oleh-wallpapers/wallpapers/templates/cell/main.js?raw";
import gridCode from "@oleh-wallpapers/wallpapers/templates/grid/main.js?raw";
import { beforeAll, describe, expect, it } from "vitest";
import { defaultTheme } from "../theme";
import { highlight, splitLines } from "./highlight";
import { loadMonaco, type MonacoRuntime } from "./load-monaco";
import { monacoTheme } from "./monaco-theme";

const EDGE_CASES = [
  "/** doc */ const re = /a[/\\]]+b/gi, n = 0x1F + 1.5e3 + 0o7 + 0b1 + 10n;",
  "class Thing extends Base { #secret = 1; static get value() { return this.#secret; } }",
  `const text = \`cost \${ctx.params.speed + { a: 1 }.a} $ end\`;`,
  "if (cell.x > 2 && !done) return typeof state === 'object' ? 'yes' : \"no\";",
  "/* open",
  "   still a comment */ grid.set(0, 0, { char: '\\u2588' });",
  "const broken = 'unterminated",
  "async function* gen() { yield await Promise.all([]); }",
  "x = a / b / c; y = ctx.time/2;",
].join("\n");

const JSON_EDGE_CASES = '{\n  "a": [1, true, null, "s"],\n  // note\n  "b": { "c": -2.5e3 }\n}';

let runtime: MonacoRuntime;

async function jsonTokenizerReady() {
  const { editor } = runtime.monaco;
  const model = editor.createModel("{}", "json");
  const tokenized = () =>
    editor.tokenize('{"a": 1}', "json")[0]?.some((token) => token.type.endsWith(".json"));
  while (!tokenized()) await new Promise((resolve) => setTimeout(resolve, 20));
  model.dispose();
}

beforeAll(async () => {
  runtime = await loadMonaco();
  await jsonTokenizerReady();
});

function monacoColor(type: string): string {
  const rules = monacoTheme(defaultTheme).rules;
  let best = rules.find((rule) => rule.token === "");
  for (const rule of rules) {
    if (rule.token && (type === rule.token || type.startsWith(`${rule.token}.`))) {
      if (!best || rule.token.length > best.token.length) best = rule;
    }
  }
  return `#${best?.foreground ?? ""}`;
}

function monacoColors(language: string, text: string): string[][] {
  return runtime.monaco.editor.tokenize(text, language).map((tokens, index) => {
    const line = splitLines(text)[index] ?? "";
    return Array.from(line, (_, column) => {
      const token = tokens.findLast((candidate) => candidate.offset <= column);
      return monacoColor(token?.type ?? "");
    });
  });
}

function staticColors(language: string, text: string): string[][] {
  return highlight(language, splitLines(text)).map((line) =>
    line.flatMap((span) => Array.from(span.text, () => defaultTheme.code[span.kind])),
  );
}

function visibleDifferences(language: string, text: string): string[] {
  const lines = splitLines(text);
  const expected = monacoColors(language, text);
  const actual = staticColors(language, text);
  return lines.flatMap((line, row) =>
    Array.from(line).flatMap((char, column) => {
      if (/\s/.test(char)) return [];
      const want = expected[row]?.[column];
      const got = actual[row]?.[column];
      return want === got ? [] : [`${row + 1}:${column + 1} ${char} monaco=${want} static=${got}`];
    }),
  );
}

describe("highlight matches the Monaco tokenizer", () => {
  it.each([
    ["plasma", plasmaCode],
    ["rain", rainCode],
    ["cell template", cellCode],
    ["grid template", gridCode],
    ["edge cases", EDGE_CASES],
  ])("colors the %s code the same", (_, code) => {
    expect(visibleDifferences("wallpaper-js", code)).toEqual([]);
  });

  it.each([
    ["plasma", plasmaManifest],
    ["rain", rainManifest],
    ["edge cases", JSON_EDGE_CASES],
  ])("colors the %s manifest the same", (_, text) => {
    expect(visibleDifferences("json", text)).toEqual([]);
  });
});
