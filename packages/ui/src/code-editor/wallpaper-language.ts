import type { languages } from "monaco-editor/editor/editor.api.js";

const MEMBER_CALL = /(\.)([a-zA-Z_$][\w$]*)(?=\s*\()/;
const MEMBER = /(\.)([a-zA-Z_$][\w$]*)/;
const API_OBJECTS = /\b(?:ctx|cell|grid|state)\b/;
const FUNCTION_CALL = /[a-zA-Z_$][\w$]*(?=\s*\()/;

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
