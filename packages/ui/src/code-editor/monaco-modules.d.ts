declare module "monaco-editor/languages/definitions/javascript/javascript.js" {
  import type { languages } from "monaco-editor/editor/editor.api.js";

  export const conf: languages.LanguageConfiguration;
  export const language: languages.IMonarchLanguage;
}

declare module "monaco-editor/languages/features/json/tokenization.js" {
  type JsonState = { readonly __brand: "JsonState" };

  export function createTokenizationSupport(supportComments: boolean): {
    getInitialState(): JsonState;
    tokenize(
      line: string,
      state: JsonState,
    ): { tokens: { startIndex: number; scopes: string }[]; endState: JsonState };
  };
}

declare module "monaco-editor/editor/common/model/indentationGuesser.js" {
  export function guessIndentation(
    source: {
      getLineCount(): number;
      getLineLength(lineNumber: number): number;
      getLineContent(lineNumber: number): string;
      getLineCharCode(lineNumber: number, index: number): number;
    },
    defaultTabSize: number,
    defaultInsertSpaces: boolean,
  ): { insertSpaces: boolean; tabSize: number };
}

declare module "monaco-editor/editor/common/model/utils.js" {
  export function computeIndentLevel(line: string, tabSize: number): number;
}
