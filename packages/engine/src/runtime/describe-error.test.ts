import { Script } from "node:vm";
import { describe, expect, it } from "vitest";
import { describeError } from "./describe-error";

const URL = "blob:http://localhost:5173/3f2a";

function errorWithStack(stack: string, message = "boom"): Error {
  const error = new Error(message);
  error.stack = stack;
  return error;
}

describe("describeError", () => {
  it("reads the line of the first stack frame in the wallpaper module", () => {
    const error = errorWithStack(
      [
        "Error: boom",
        "    at helper (blob:http://localhost:5173/other:9:1)",
        `    at main (${URL}:12:7)`,
        `    at outer (${URL}:40:3)`,
      ].join("\n"),
    );
    expect(describeError(error, URL)).toEqual({ message: "boom", line: 12 });
  });

  it("reads a frame without function name", () => {
    expect(describeError(errorWithStack(`Error: x\n    at ${URL}:5:2`), URL).line).toBe(5);
  });

  it("returns null when no frame points at the module", () => {
    const error = errorWithStack("Error: boom\n    at runtime (http://localhost/app.js:3:4)");
    expect(describeError(error, URL).line).toBeNull();
  });

  it("does not match a different module whose url starts with the same text", () => {
    const error = errorWithStack(`Error: x\n    at f (${URL}2:3:4)`);
    expect(describeError(error, URL).line).toBeNull();
  });

  it("returns null when the stack is missing", () => {
    const error = new Error("no stack");
    Object.defineProperty(error, "stack", { value: undefined });
    expect(describeError(error, URL)).toEqual({ message: "no stack", line: null });
  });

  it("prefixes the error name unless it is plain Error", () => {
    expect(describeError(new TypeError("x is not a function"), URL).message).toBe(
      "TypeError: x is not a function",
    );
    expect(describeError(new Error("plain"), URL).message).toBe("plain");
  });

  it.each([
    ["a string", "just text", "just text"],
    ["a number", 42, "42"],
    ["null", null, "null"],
    ["undefined", undefined, "undefined"],
    ["a plain object", { code: 1 }, "[object Object]"],
  ])("accepts %s as the thrown value", (_name, thrown, message) => {
    expect(describeError(thrown, URL)).toEqual({ message, line: null });
  });

  it("survives a thrown value that throws when converted to string", () => {
    const hostile = {
      toString() {
        throw new Error("nope");
      },
    };
    expect(describeError(hostile, URL)).toEqual({ message: "Unknown error", line: null });
    expect(describeError(Object.create(null), URL).message).toBe("Unknown error");
  });

  it("survives an error whose message getter throws", () => {
    const error = new Error("x");
    Object.defineProperty(error, "message", {
      get() {
        throw new Error("nope");
      },
    });
    expect(describeError(error, URL).message).toBe("Unknown error");
  });

  it("survives an error whose stack getter throws", () => {
    const error = new Error("x");
    Object.defineProperty(error, "stack", {
      get() {
        throw new Error("nope");
      },
    });
    expect(describeError(error, URL)).toEqual({ message: "x", line: null });
  });

  it("converts a non-string message to a string", () => {
    const numeric = Object.assign(new Error("x"), { message: 404 });
    const list = Object.assign(new Error("x"), { message: ["a"] });
    const symbol = Object.assign(new Error("x"), { message: Symbol("s") });
    expect(describeError(numeric, URL).message).toBe("404");
    expect(describeError(list, URL).message).toBe("a");
    expect(describeError(symbol, URL).message).toBe("Unknown error");
  });

  it("cuts a long non-string message", () => {
    const long = Object.assign(new Error("x"), { message: ["c".repeat(3000)] });
    expect(describeError(long, URL).message).toHaveLength(1000);
  });

  it("reads the stack only once", () => {
    let reads = 0;
    const error = new Error("x");
    Object.defineProperty(error, "stack", {
      get() {
        reads++;
        return `Error: x\n    at ${URL}:6:1`;
      },
    });
    expect(describeError(error, URL).line).toBe(6);
    expect(reads).toBe(1);
  });

  it("returns null for a line that is not a safe integer", () => {
    const error = errorWithStack(`Error: x\n    at ${URL}:99999999999999999999:1`);
    expect(describeError(error, URL).line).toBeNull();
  });

  it("returns null when the stack is not a string", () => {
    const error = new Error("x");
    Object.defineProperty(error, "stack", { value: { toString: () => URL } });
    expect(describeError(error, URL).line).toBeNull();
  });

  it("cuts the message at 1000 characters", () => {
    expect(describeError(new Error("a".repeat(5000)), URL).message).toHaveLength(1000);
    expect(describeError("b".repeat(1001), URL).message).toHaveLength(1000);
  });

  it("finds the line of an error thrown by real code compiled under that url", () => {
    const script = new Script('\n\nfunction run() {\n  throw new Error("real");\n}\nrun();', {
      filename: URL,
    });
    let caught: unknown;
    try {
      script.runInThisContext();
    } catch (thrown) {
      caught = thrown;
    }
    expect(describeError(caught, URL)).toEqual({ message: "real", line: 4 });
  });
});
