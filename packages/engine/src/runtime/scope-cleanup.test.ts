import { describe, expect, it } from "vitest";
import { FORBIDDEN_GLOBALS, stripForbiddenGlobals } from "./scope-cleanup";

function createScope() {
  const base: Record<string, unknown> = {};
  const middle = Object.create(base) as Record<string, unknown>;
  const scope = Object.create(middle) as Record<string, unknown>;
  return { base, middle, scope };
}

describe("stripForbiddenGlobals", () => {
  it("removes names from the scope and from every prototype", () => {
    const { base, middle, scope } = createScope();
    base.fetch = () => 1;
    middle.indexedDB = {};
    scope.WebSocket = class {};
    scope.navigator = {};
    expect(stripForbiddenGlobals(scope)).toEqual([]);
    expect(typeof scope.fetch).toBe("undefined");
    expect(typeof scope.indexedDB).toBe("undefined");
    expect(typeof scope.WebSocket).toBe("undefined");
    expect(typeof scope.navigator).toBe("undefined");
    expect(Object.hasOwn(base, "fetch")).toBe(false);
  });

  it("removes accessors", () => {
    const { middle, scope } = createScope();
    Object.defineProperty(middle, "navigator", { get: () => ({}), configurable: true });
    expect(stripForbiddenGlobals(scope)).toEqual([]);
    expect(typeof scope.navigator).toBe("undefined");
  });

  it("blanks a writable property that cannot be deleted", () => {
    const { scope } = createScope();
    Object.defineProperty(scope, "Worker", { value: class {}, writable: true });
    expect(stripForbiddenGlobals(scope)).toEqual([]);
    expect(typeof scope.Worker).toBe("undefined");
  });

  it("reports a name that stays visible", () => {
    const { scope } = createScope();
    Object.defineProperty(scope, "caches", { value: {}, writable: false });
    expect(stripForbiddenGlobals(scope)).toEqual(["caches"]);
  });

  it("leaves unrelated names alone", () => {
    const { scope } = createScope();
    scope.Math = Math;
    expect(stripForbiddenGlobals(scope)).toEqual([]);
    expect(scope.Math).toBe(Math);
  });

  it("covers the network, storage, messaging and worker APIs", () => {
    expect(FORBIDDEN_GLOBALS).toEqual(
      expect.arrayContaining([
        "fetch",
        "indexedDB",
        "BroadcastChannel",
        "Worker",
        "postMessage",
        "FontFace",
        "fonts",
      ]),
    );
  });
});
