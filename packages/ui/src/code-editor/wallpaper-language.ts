import type { languages } from "monaco-editor/editor/editor.api.js";

export const MEMBER_CALL = /(\.)([a-zA-Z_$][\w$]*)(?=\s*\()/;
export const MEMBER = /(\.)([a-zA-Z_$][\w$]*)/;
export const API_OBJECTS = /\b(?:ctx|cell|grid|state)\b/;
export const FUNCTION_CALL = /[a-zA-Z_$][\w$]*(?=\s*\()/;

export function wallpaperLanguage(base: languages.IMonarchLanguage): languages.IMonarchLanguage {
  const tokenizer = base.tokenizer as Record<string, languages.IMonarchLanguageRule[]>;
  return {
    ...base,
    tokenizer: {
      ...tokenizer,
      common: [
        [MEMBER_CALL, ["delimiter", "function"]],
        [MEMBER, ["delimiter", "identifier"]],
        [API_OBJECTS, "type.identifier"],
        [FUNCTION_CALL, { cases: { "@keywords": "keyword", "@default": "function" } }],
        ...(tokenizer.common ?? []),
      ],
    },
  };
}
