export function numberLiteral(value: number): string {
  const number = Number(value);
  const finite = Number.isFinite(number) ? number : 0;
  const text = Object.is(finite, -0) ? "-0" : String(finite);
  return finite < 0 || text === "-0" ? `(${text})` : text;
}

export function colorLiteral(value: number): string {
  const number = Number(value);
  const channels = Number.isInteger(number) ? number & 0xffffff : 0;
  return `0x${channels.toString(16).padStart(6, "0")}`;
}

export function stringLiteral(value: string): string {
  return JSON.stringify(value)
    .replaceAll("<", "\\u003c")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");
}

export function arrayLiteral(items: readonly string[]): string {
  return `[${items.join(", ")}]`;
}
