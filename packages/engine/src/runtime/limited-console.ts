const MAX_CALLS = 200;
const MAX_TEXT_BYTES = 5000;

const Bytes = Uint8Array;
const copyBuffer = new ArrayBuffer(MAX_TEXT_BYTES);
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const encodeInto = encoder.encodeInto.bind(encoder);
const decode = decoder.decode.bind(decoder);

export type ConsoleTarget = Pick<Console, "debug" | "info" | "log" | "warn" | "error">;

function toText(value: unknown): string {
  try {
    if (typeof value !== "object" || value === null) return String(value);
    if (value instanceof Error) return `${value.name}: ${value.message}`;
    return JSON.stringify(value) ?? "undefined";
  } catch {
    return "[unprintable value]";
  }
}

function copyStart(text: string): string {
  const { written } = encodeInto(text, new Bytes(copyBuffer));
  return decode(new Bytes(copyBuffer, 0, written));
}

export function createLimitedConsole(target: ConsoleTarget) {
  let calls = 0;
  const forwardTo =
    (method: keyof ConsoleTarget) =>
    (...values: unknown[]) => {
      if (calls > MAX_CALLS) return;
      calls++;
      if (calls > MAX_CALLS) {
        target.warn(`Console output stopped after ${MAX_CALLS} messages`);
        return;
      }
      target[method](copyStart(values.map(toText).join(" ")));
    };
  const ignored = Object.fromEntries(Object.keys(target).map((name) => [name, () => undefined]));
  return {
    ...ignored,
    debug: forwardTo("debug"),
    info: forwardTo("info"),
    log: forwardTo("log"),
    warn: forwardTo("warn"),
    error: forwardTo("error"),
    table: forwardTo("log"),
    dir: forwardTo("log"),
  };
}
