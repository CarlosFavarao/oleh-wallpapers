import type { Manifest, ParamSpec } from "./manifest";

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

function propertyName(key: string): string {
  return IDENTIFIER.test(key) ? key : JSON.stringify(key);
}

function typeOf(spec: ParamSpec): string {
  switch (spec.type) {
    case "number":
    case "color":
      return "number";
    case "boolean":
      return "boolean";
    case "select":
      return spec.options.map((option) => JSON.stringify(option)).join(" | ");
  }
}

export function paramsDeclaration(manifest: Manifest): string {
  const entries = Object.entries(manifest.params);
  if (entries.length === 0) return "";
  const members = entries.map(([key, spec]) => `  readonly ${propertyName(key)}: ${typeOf(spec)};`);
  return `interface Params {\n${members.join("\n")}\n}\n`;
}
