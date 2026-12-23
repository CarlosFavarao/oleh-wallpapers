import { guessIndentation } from "monaco-editor/editor/common/model/indentationGuesser.js";
import { computeIndentLevel } from "monaco-editor/editor/common/model/utils.js";

export const DEFAULT_TAB_SIZE = 2;

export type Indentation = { readonly tabSize: number; readonly guides: readonly number[] };

const NO_CONTENT = -1;

function lineSource(lines: readonly string[]) {
  const line = (lineNumber: number) => lines[lineNumber - 1] ?? "";
  return {
    getLineCount: () => lines.length,
    getLineLength: (lineNumber: number) => line(lineNumber).length,
    getLineContent: line,
    getLineCharCode: (lineNumber: number, index: number) => line(lineNumber).charCodeAt(index),
  };
}

function nearestContent(levels: readonly number[], from: number, step: 1 | -1): number {
  for (let index = from; index >= 0 && index < levels.length; index += step) {
    const level = levels[index] ?? NO_CONTENT;
    if (level !== NO_CONTENT) return level;
  }
  return NO_CONTENT;
}

function whitespaceLineGuides(above: number, below: number, tabSize: number): number {
  if (above === NO_CONTENT || below === NO_CONTENT) return 0;
  if (above < below) return 1 + Math.floor(above / tabSize);
  if (above === below) return Math.ceil(below / tabSize);
  return 1 + Math.floor(below / tabSize);
}

export type ActiveGuide = {
  readonly level: number;
  readonly fromRow: number;
  readonly toRow: number;
};

export function activeGuideAtFirstLine(guides: readonly number[]): ActiveGuide | null {
  const cursorLevel = guides[0] ?? 0;
  const nextLevel = guides[1] ?? 0;
  const opensScope = nextLevel === cursorLevel + 1;
  const level = opensScope ? nextLevel : cursorLevel;
  if (level === 0) return null;
  const fromRow = opensScope ? 1 : 0;
  let toRow = fromRow;
  while ((guides[toRow + 1] ?? 0) >= level) toRow += 1;
  return { level, fromRow, toRow };
}

export function indentation(lines: readonly string[]): Indentation {
  const { tabSize } = guessIndentation(lineSource(lines), DEFAULT_TAB_SIZE, true);
  const levels = lines.map((line) => computeIndentLevel(line, tabSize));
  const guides = levels.map((level, index) =>
    level === NO_CONTENT
      ? whitespaceLineGuides(
          nearestContent(levels, index - 1, -1),
          nearestContent(levels, index + 1, 1),
          tabSize,
        )
      : Math.ceil(level / tabSize),
  );
  return { tabSize, guides };
}
