import { describe, expect, it, vi } from "vitest";
import { createLimitedConsole } from "./limited-console";

function createTarget() {
  const lines: string[] = [];
  const write = (method: string) => (text: string) => lines.push(`${method} ${text}`);
  const target = {
    debug: write("debug"),
    info: write("info"),
    log: write("log"),
    warn: write("warn"),
    error: write("error"),
    time: write("time"),
  };
  return { lines, limited: createLimitedConsole(target) };
}

describe("createLimitedConsole", () => {
  it("forwards values as text to the same method", () => {
    const { lines, limited } = createTarget();
    limited.log("a", 1, null, undefined, { b: [2] }, new TypeError("bad"));
    limited.error("e");
    limited.table([1]);
    expect(lines).toEqual([
      'log a 1 null undefined {"b":[2]} TypeError: bad',
      "error e",
      "log [1]",
    ]);
  });

  it("stops after 200 messages and says so once", () => {
    const { lines, limited } = createTarget();
    for (let i = 0; i < 1000; i++) limited.log(i);
    expect(lines).toHaveLength(201);
    expect(lines.at(-1)).toBe("warn Console output stopped after 200 messages");
  });

  it("cuts long messages", () => {
    const { lines, limited } = createTarget();
    limited.log(...new Array(1000).fill("x".repeat(5000)));
    expect(lines[0]).toHaveLength("log ".length + 5000);
  });

  it("cuts long messages even when the wallpaper replaces the builtins", () => {
    const { lines, limited } = createTarget();
    const huge = "z".repeat(100_000);
    vi.spyOn(Array.prototype, "join").mockReturnValue(huge);
    vi.spyOn(String.prototype, "slice").mockReturnValue(huge);
    limited.log("a");
    vi.restoreAllMocks();
    expect(lines[0]).toHaveLength("log ".length + 5000);
  });

  it("never throws on values that cannot be printed", () => {
    const { lines, limited } = createTarget();
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    limited.log(cyclic, Symbol("s"), 1n, Object.create(null));
    expect(lines).toEqual(["log [unprintable value] Symbol(s) 1 {}"]);
  });

  it("keeps the other console methods callable without output", () => {
    const { lines, limited } = createTarget();
    expect(Reflect.get(limited, "time")).toBeTypeOf("function");
    Reflect.apply(Reflect.get(limited, "time"), undefined, ["t"]);
    expect(lines).toEqual([]);
  });
});
