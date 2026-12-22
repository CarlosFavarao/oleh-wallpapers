export type Insertion = { at: number; length: number };

export type TypedSource = {
  source: string;
  insertions: readonly Insertion[];
};

const EXPORT_AT_LINE_START =
  /([ \t]*)export\s+(?:async\s+function\s*|function\s+|const\s+|let\s+|var\s+)(setup|main|frame|resize)\b/y;

const TYPE_FOR_EXPORT = {
  setup: "WallpaperSetup",
  main: "WallpaperMain",
  frame: "WallpaperFrame",
  resize: "WallpaperResize",
} as const;

type Site = { at: number; name: keyof typeof TYPE_FOR_EXPORT };

function skipQuoted(text: string, start: number): number {
  const quote = text.charAt(start);
  let index = start + 1;
  while (index < text.length && text.charAt(index) !== quote) {
    if (text.charAt(index) === "\n") return index;
    index += text.charAt(index) === "\\" ? 2 : 1;
  }
  return index + 1;
}

const REGEX_PRECEDERS = "\n(,=:[!&|?{};+-*%<>~^";
const REGEX_KEYWORDS = ["return", "typeof"];
const IDENTIFIER_CHAR = /[\w$]/;

function skipRegex(text: string, start: number): number {
  let index = start + 1;
  let inClass = false;
  while (index < text.length) {
    const char = text.charAt(index);
    if (char === "\n") return index;
    if (char === "\\") {
      index += 2;
      continue;
    }
    index += 1;
    if (char === "[") inClass = true;
    else if (char === "]") inClass = false;
    else if (char === "/" && !inClass) break;
  }
  while (IDENTIFIER_CHAR.test(text.charAt(index))) index += 1;
  return index;
}

function skipTemplate(text: string, start: number, sites: Site[]): number {
  let index = start + 1;
  while (index < text.length && text.charAt(index) !== "`") {
    if (text.charAt(index) === "\\") {
      index += 2;
    } else if (text.startsWith("${", index)) {
      index = scanCode(text, index + 2, sites, true);
    } else {
      index += 1;
    }
  }
  return index + 1;
}

type Previous = { char: string; word: string };

function opensRegex(previous: Previous, word: string): boolean {
  if (REGEX_PRECEDERS.includes(previous.char)) return true;
  return REGEX_KEYWORDS.includes(word || previous.word);
}

function scanCode(text: string, start: number, sites: Site[], insideTemplate: boolean): number {
  let index = start;
  let depth = 0;
  let atLineStart = start === 0;
  const previous: Previous = { char: "\n", word: "" };
  let word = "";
  const settle = (char: string) => {
    previous.word = word;
    previous.char = char;
    word = "";
  };
  while (index < text.length) {
    if (atLineStart) {
      EXPORT_AT_LINE_START.lastIndex = index;
      const match = EXPORT_AT_LINE_START.exec(text);
      if (match) {
        const name = match[2] as Site["name"];
        sites.push({ at: index + (match[1]?.length ?? 0), name });
      }
      atLineStart = false;
    }
    const char = text.charAt(index);
    if (char === "\n") {
      atLineStart = true;
      settle("\n");
      index += 1;
    } else if (char === " " || char === "\t" || char === "\r") {
      previous.word = word || previous.word;
      word = "";
      index += 1;
    } else if (text.startsWith("//", index)) {
      const end = text.indexOf("\n", index);
      index = end === -1 ? text.length : end;
    } else if (text.startsWith("/*", index)) {
      const end = text.indexOf("*/", index + 2);
      index = end === -1 ? text.length : end + 2;
    } else if (char === "/" && opensRegex(previous, word)) {
      index = skipRegex(text, index);
      settle("r");
    } else if (char === '"' || char === "'") {
      index = skipQuoted(text, index);
      settle("s");
    } else if (char === "`") {
      index = skipTemplate(text, index, sites);
      settle("s");
    } else if (IDENTIFIER_CHAR.test(char)) {
      word += char;
      previous.char = char;
      index += 1;
    } else {
      if (char === "{") depth += 1;
      if (char === "}") {
        if (insideTemplate && depth === 0) return index + 1;
        depth -= 1;
      }
      settle(char);
      index += 1;
    }
  }
  return index;
}

export function typedSource(text: string): TypedSource {
  const sites: Site[] = [];
  scanCode(text, 0, sites, false);
  const insertions: Insertion[] = [];
  let source = "";
  let cursor = 0;
  for (const { at, name } of sites) {
    const annotation = `/** @type {${TYPE_FOR_EXPORT[name]}} */ `;
    source += text.slice(cursor, at) + annotation;
    insertions.push({ at, length: annotation.length });
    cursor = at;
  }
  return { source: source + text.slice(cursor), insertions };
}

export function toTypedOffset(insertions: readonly Insertion[], offset: number): number {
  let shift = 0;
  for (const insertion of insertions) {
    if (insertion.at > offset) break;
    shift += insertion.length;
  }
  return offset + shift;
}

export function fromTypedOffset(insertions: readonly Insertion[], offset: number): number {
  let shift = 0;
  for (const insertion of insertions) {
    const start = insertion.at + shift;
    if (start >= offset) break;
    const end = start + insertion.length;
    if (offset < end) return insertion.at;
    shift += insertion.length;
  }
  return offset - shift;
}
