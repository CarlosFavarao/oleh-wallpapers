const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export function isHexColor(text: string): boolean {
  return HEX_COLOR.test(text);
}

export function hexColorToNumber(text: string): number {
  const digits = text.slice(1);
  const full = digits.length === 3 ? [...digits].map((digit) => digit + digit).join("") : digits;
  return Number.parseInt(full, 16);
}

export function parseHexColor(text: string): number | null {
  return isHexColor(text) ? hexColorToNumber(text) : null;
}
