import { createTokenizationSupport } from "monaco-editor/languages/features/json/tokenization.js";
import type { CodeToken } from "../theme";
import { highlightWallpaper } from "./highlight-wallpaper";

export type CodeSpan = { readonly text: string; readonly kind: CodeToken };
export type CodeLine = readonly CodeSpan[];

export function splitLines(text: string): string[] {
  return text.split(/\r\n|\r|\n/);
}

function jsonKind(scope: string): CodeToken {
  if (scope.startsWith("keyword")) return "keyword";
  if (scope.startsWith("string.key")) return "type";
  if (scope.startsWith("string")) return "string";
  if (scope.startsWith("number")) return "number";
  if (scope.startsWith("comment")) return "comment";
  return "plain";
}

function highlightJson(lines: readonly string[]): CodeLine[] {
  const support = createTokenizationSupport(true);
  let state = support.getInitialState();
  return lines.map((line) => {
    const { tokens, endState } = support.tokenize(line, state);
    state = endState;
    return tokens.map((token, index) => ({
      text: line.slice(Math.max(token.startIndex, 0), tokens[index + 1]?.startIndex ?? line.length),
      kind: jsonKind(token.scopes),
    }));
  });
}

function mergeSameKind(line: CodeLine): CodeLine {
  const merged: CodeSpan[] = [];
  for (const span of line) {
    const last = merged[merged.length - 1];
    if (last && last.kind === span.kind)
      merged[merged.length - 1] = { ...last, text: last.text + span.text };
    else if (span.text) merged.push(span);
  }
  return merged;
}

function tokenize(language: string, lines: readonly string[]): CodeLine[] {
  if (language === "json") return highlightJson(lines);
  if (language === "wallpaper-js") return highlightWallpaper(lines);
  return lines.map((line) => [{ text: line, kind: "plain" }]);
}

export function highlight(language: string, lines: readonly string[]): CodeLine[] {
  return tokenize(language, lines).map(mergeSameKind);
}
