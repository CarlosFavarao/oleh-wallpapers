import type { ManifestError } from "@oleh-wallpapers/engine";

type Scan = { text: string; pos: number };

const WHITESPACE = /\s/;

function skipWhitespace(scan: Scan): void {
  while (scan.pos < scan.text.length && WHITESPACE.test(scan.text.charAt(scan.pos))) scan.pos += 1;
}

function readString(scan: Scan): string {
  const start = scan.pos;
  scan.pos += 1;
  while (scan.pos < scan.text.length && scan.text.charAt(scan.pos) !== '"') {
    scan.pos += scan.text.charAt(scan.pos) === "\\" ? 2 : 1;
  }
  scan.pos += 1;
  return JSON.parse(scan.text.slice(start, scan.pos)) as string;
}

function skipValue(scan: Scan): void {
  skipWhitespace(scan);
  const first = scan.text.charAt(scan.pos);
  if (first === '"') {
    readString(scan);
    return;
  }
  if (first === "{" || first === "[") {
    let depth = 0;
    while (scan.pos < scan.text.length) {
      const char = scan.text.charAt(scan.pos);
      if (char === '"') {
        readString(scan);
        continue;
      }
      if (char === "{" || char === "[") depth += 1;
      if (char === "}" || char === "]") depth -= 1;
      scan.pos += 1;
      if (depth === 0) return;
    }
    return;
  }
  while (scan.pos < scan.text.length && !",}]".includes(scan.text.charAt(scan.pos))) {
    scan.pos += 1;
  }
}

function findMember(scan: Scan, segment: string): { memberPos: number; valuePos: number } | null {
  const open = scan.text.charAt(scan.pos);
  const isObject = open === "{";
  if (!isObject && open !== "[") return null;
  scan.pos += 1;
  let index = 0;
  for (;;) {
    skipWhitespace(scan);
    const char = scan.text.charAt(scan.pos);
    if (char === "" || char === "}" || char === "]") return null;
    if (char === ",") {
      scan.pos += 1;
      continue;
    }
    const memberPos = scan.pos;
    let matches: boolean;
    if (isObject) {
      matches = readString(scan) === segment;
      skipWhitespace(scan);
      scan.pos += 1;
      skipWhitespace(scan);
    } else {
      matches = String(index) === segment;
      index += 1;
    }
    if (matches) return { memberPos, valuePos: scan.pos };
    skipValue(scan);
  }
}

function lineAt(text: string, pos: number): number {
  let line = 1;
  for (let index = 0; index < pos && index < text.length; index += 1) {
    if (text.charAt(index) === "\n") line += 1;
  }
  return line;
}

export function lineOfPath(text: string, path: string): number {
  const scan: Scan = { text, pos: 0 };
  skipWhitespace(scan);
  let line = lineAt(text, scan.pos);
  if (path === "") return line;
  for (const segment of path.split(".")) {
    const member = findMember(scan, segment);
    if (!member) break;
    line = lineAt(text, member.memberPos);
    scan.pos = member.valuePos;
  }
  return line;
}

export function lineOfError(text: string, error: ManifestError): number | null {
  if (error.path !== "") return lineOfPath(text, error.path);
  const reported = /\(line (\d+) column \d+\)/.exec(error.message);
  if (reported?.[1]) return Number(reported[1]);
  const position = /position (\d+)/.exec(error.message);
  if (position?.[1]) return lineAt(text, Number(position[1]));
  return null;
}
