import type { CodeToken } from "../theme";
import type { CodeLine, CodeSpan } from "./highlight";
import { API_OBJECTS, FUNCTION_CALL, MEMBER, MEMBER_CALL } from "./wallpaper-language";

type StateName =
  | "root"
  | "comment"
  | "regexp"
  | "regexrange"
  | "stringDouble"
  | "stringSingle"
  | "stringBacktick"
  | "bracketCounting";

type Kinds = CodeToken | readonly CodeToken[] | ((match: string) => CodeToken);

type Rule = {
  readonly pattern: RegExp;
  readonly kinds: Kinds;
  readonly next?: StateName | "pop";
};

const KEYWORDS = new Set([
  "break",
  "case",
  "catch",
  "class",
  "continue",
  "const",
  "constructor",
  "debugger",
  "default",
  "delete",
  "do",
  "else",
  "export",
  "extends",
  "false",
  "finally",
  "for",
  "from",
  "function",
  "get",
  "if",
  "import",
  "in",
  "instanceof",
  "let",
  "new",
  "null",
  "return",
  "set",
  "static",
  "super",
  "switch",
  "symbol",
  "this",
  "throw",
  "true",
  "try",
  "typeof",
  "undefined",
  "var",
  "void",
  "while",
  "with",
  "yield",
  "async",
  "await",
  "of",
]);

const SYMBOLS = String.raw`[=><!~?:&|+\-*\/\^%]+`;
const ESCAPES = String.raw`\\(?:[abfnrtv\\"']|x[0-9A-Fa-f]{1,4}|u[0-9A-Fa-f]{4}|U[0-9A-Fa-f]{8})`;
const DIGITS = String.raw`\d+(?:_+\d+)*`;
const OCTAL_DIGITS = "[0-7]+(?:_+[0-7]+)*";
const BINARY_DIGITS = "[0-1]+(?:_+[0-1]+)*";
const HEX_DIGITS = "[[0-9a-fA-F]+(?:_+[0-9a-fA-F]+)*";
const REGEXP_CTL = String.raw`[(){}\[\]\$\^|\-*+?\.]`;
const REGEXP_ESC = String.raw`\\(?:[bBdDfnrstvwWn0\\\/]|${REGEXP_CTL}|c[A-Z]|x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4})`;

function anchored(source: string): RegExp {
  return new RegExp(`^(?:${source})`);
}

function rule(source: string, kinds: Kinds, next?: StateName | "pop"): Rule {
  return next ? { pattern: anchored(source), kinds, next } : { pattern: anchored(source), kinds };
}

const keywordOr =
  (fallback: CodeToken) =>
  (match: string): CodeToken =>
    KEYWORDS.has(match) ? "keyword" : fallback;

const COMMON: readonly Rule[] = [
  rule(MEMBER_CALL.source, ["plain", "function"]),
  rule(MEMBER.source, ["plain", "plain"]),
  rule(API_OBJECTS.source, "type"),
  rule(FUNCTION_CALL.source, keywordOr("function")),
  rule(String.raw`#?[a-z_$][\w$]*`, keywordOr("plain")),
  rule(String.raw`[A-Z][\w$]*`, "type"),
  rule(String.raw`[ \t\r\n]+`, "plain"),
  rule(String.raw`\/\*`, "comment", "comment"),
  rule(String.raw`\/\/.*$`, "comment"),
  rule(String.raw`\/(?=(?:[^\\\/]|\\.)+\/[dgimsuy]*\s*(?:\.|;|,|\)|\]|\}|$))`, "plain", "regexp"),
  rule(String.raw`[()\[\]]`, "plain"),
  rule(`[<>](?!${SYMBOLS})`, "plain"),
  rule("!(?=[^=]|$)", "plain"),
  rule(SYMBOLS, "plain"),
  rule(`${DIGITS}[eE](?:[\\-+]?${DIGITS})?`, "number"),
  rule(`${DIGITS}\\.${DIGITS}(?:[eE][\\-+]?${DIGITS})?`, "number"),
  rule(`0[xX]${HEX_DIGITS}n?`, "number"),
  rule(`0[oO]?${OCTAL_DIGITS}n?`, "number"),
  rule(`0[bB]${BINARY_DIGITS}n?`, "number"),
  rule(`${DIGITS}n?`, "number"),
  rule("[;,.]", "plain"),
  rule(String.raw`"(?:[^"\\]|\\.)*$`, "string"),
  rule(String.raw`'(?:[^'\\]|\\.)*$`, "string"),
  rule('"', "string", "stringDouble"),
  rule("'", "string", "stringSingle"),
  rule("`", "string", "stringBacktick"),
];

function quoted(quote: string): readonly Rule[] {
  return [
    rule(`[^\\\\${quote}]+`, "string"),
    rule(ESCAPES, "string"),
    rule(String.raw`\\.`, "string"),
    rule(quote, "string", "pop"),
  ];
}

const RULES: Record<StateName, readonly Rule[]> = {
  root: [rule("[{}]", "plain"), ...COMMON],
  comment: [
    rule(String.raw`[^\/*]+`, "comment"),
    rule(String.raw`\*\/`, "comment", "pop"),
    rule(String.raw`[\/*]`, "comment"),
  ],
  regexp: [
    rule(String.raw`\{\d+(?:,\d*)?\}`, "plain"),
    rule(String.raw`\[\^?(?=(?:[^\]\\\/]|\\.)+)`, "plain", "regexrange"),
    rule(String.raw`\((?:\?:|\?=|\?!)`, "plain"),
    rule("[()]", "plain"),
    rule(REGEXP_CTL, "plain"),
    rule(String.raw`[^\\\/]`, "plain"),
    rule(REGEXP_ESC, "plain"),
    rule(String.raw`\\\.`, "plain"),
    rule(String.raw`(\/)([dgimsuy]*)`, ["plain", "keyword"], "pop"),
  ],
  regexrange: [
    rule("-", "plain"),
    rule(String.raw`\^`, "plain"),
    rule(REGEXP_ESC, "plain"),
    rule(String.raw`[^\]]`, "plain"),
    rule(String.raw`\]`, "plain", "pop"),
  ],
  stringDouble: quoted('"'),
  stringSingle: quoted("'"),
  stringBacktick: [
    rule(String.raw`\$\{`, "plain", "bracketCounting"),
    rule("[^\\\\`$]+", "string"),
    rule(ESCAPES, "string"),
    rule(String.raw`\\.`, "string"),
    rule("`", "string", "pop"),
  ],
  bracketCounting: [
    rule(String.raw`\{`, "plain", "bracketCounting"),
    rule(String.raw`\}`, "plain", "pop"),
    ...COMMON,
  ],
};

function spansOf(match: RegExpExecArray, kinds: Kinds): CodeSpan[] {
  if (typeof kinds === "function") return [{ text: match[0], kind: kinds(match[0]) }];
  if (typeof kinds === "string") return [{ text: match[0], kind: kinds }];
  return kinds.flatMap((kind, index) => {
    const text = match[index + 1] ?? "";
    return text ? [{ text, kind }] : [];
  });
}

function tokenizeLine(line: string, stack: StateName[]): CodeSpan[] {
  const spans: CodeSpan[] = [];
  let position = 0;
  while (position < line.length) {
    const rest = line.slice(position);
    const state = stack[stack.length - 1] ?? "root";
    let advanced = 0;
    for (const { pattern, kinds, next } of RULES[state]) {
      const match = pattern.exec(rest);
      if (!match || match[0].length === 0) continue;
      spans.push(...spansOf(match, kinds));
      if (next === "pop") {
        if (stack.length > 1) stack.pop();
      } else if (next) {
        stack.push(next);
      }
      advanced = match[0].length;
      break;
    }
    if (advanced === 0) {
      spans.push({ text: rest.charAt(0), kind: "plain" });
      advanced = 1;
    }
    position += advanced;
  }
  return spans;
}

export function highlightWallpaper(lines: readonly string[]): CodeLine[] {
  const stack: StateName[] = ["root"];
  return lines.map((line) => tokenizeLine(line, stack));
}
