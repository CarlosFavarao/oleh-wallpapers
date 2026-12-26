import { parseHexColor } from "../color";

const MAX_WARNINGS = 20;
const MAX_QUOTED_LENGTH = 40;
const COLOR_MASK = 0xffffff;

export class ColorResolver {
  #warnings: string[] = [];
  #warned = new Set<string>();

  resolve(value: unknown, fallback: number): number {
    if (typeof value === "number") return value & COLOR_MASK;
    if (value === undefined) return fallback;
    if (typeof value === "string") {
      const parsed = parseHexColor(value);
      if (parsed !== null) return parsed;
      this.#warn(value);
      return fallback;
    }
    throw new TypeError(
      `Color must be a number or a "#rgb" / "#rrggbb" string, got ${value === null ? "null" : typeof value}`,
    );
  }

  drainWarnings(): string[] {
    if (this.#warnings.length === 0) return [];
    const warnings = this.#warnings;
    this.#warnings = [];
    return warnings;
  }

  warnOnce(key: string, message: string) {
    if (this.#warned.size >= MAX_WARNINGS || this.#warned.has(key)) return;
    this.#warned.add(key);
    this.#warnings.push(message);
  }

  #warn(value: string) {
    this.warnOnce(
      `color:${value}`,
      `Invalid color "${value.slice(0, MAX_QUOTED_LENGTH)}": use a number or "#rgb" / "#rrggbb". Using the default color`,
    );
  }
}
