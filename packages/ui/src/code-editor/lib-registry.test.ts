import { describe, expect, it } from "vitest";
import { createLibRegistry } from "./lib-registry";

function fakeHost() {
  const live = new Map<string, string>();
  let adds = 0;
  return {
    live,
    adds: () => adds,
    host: {
      addExtraLib(content: string, filePath: string) {
        adds += 1;
        live.set(filePath, content);
        return { dispose: () => live.delete(filePath) };
      },
    },
  };
}

const API = { filePath: "file:///api.d.ts", content: "type A = 1" };

describe("lib registry", () => {
  it("adds a lib once for two owners and keeps it until the last one leaves", () => {
    const { host, live, adds } = fakeHost();
    const registry = createLibRegistry(host);
    const first = Symbol("first");
    const second = Symbol("second");
    registry.acquire(first, API);
    registry.acquire(second, API);
    expect(adds()).toBe(1);
    registry.release(first, API.filePath);
    expect(live.has(API.filePath)).toBe(true);
    registry.release(second, API.filePath);
    expect(live.has(API.filePath)).toBe(false);
  });

  it("replaces the content when an owner acquires different content", () => {
    const { host, live } = fakeHost();
    const registry = createLibRegistry(host);
    const first = Symbol("first");
    const second = Symbol("second");
    registry.acquire(first, API);
    registry.acquire(second, API);
    registry.acquire(first, { ...API, content: "type A = 2" });
    expect(live.get(API.filePath)).toBe("type A = 2");
    registry.release(first, API.filePath);
    expect(live.has(API.filePath)).toBe(true);
  });

  it("restores the content of the remaining owner when the latest one leaves", () => {
    const { host, live } = fakeHost();
    const registry = createLibRegistry(host);
    const first = Symbol("first");
    const second = Symbol("second");
    registry.acquire(first, { ...API, content: "type A = first" });
    registry.acquire(second, { ...API, content: "type A = second" });
    expect(live.get(API.filePath)).toBe("type A = second");
    registry.release(second, API.filePath);
    expect(live.get(API.filePath)).toBe("type A = first");
    registry.release(first, API.filePath);
    expect(live.has(API.filePath)).toBe(false);
  });

  it("keeps the latest content when an older owner leaves", () => {
    const { host, live } = fakeHost();
    const registry = createLibRegistry(host);
    const first = Symbol("first");
    const second = Symbol("second");
    registry.acquire(first, { ...API, content: "type A = first" });
    registry.acquire(second, { ...API, content: "type A = second" });
    registry.release(first, API.filePath);
    expect(live.get(API.filePath)).toBe("type A = second");
  });

  it("gives the lib to the owner that acquired it last", () => {
    const { host, live } = fakeHost();
    const registry = createLibRegistry(host);
    const first = Symbol("first");
    const second = Symbol("second");
    registry.acquire(first, { ...API, content: "type A = first" });
    registry.acquire(second, { ...API, content: "type A = second" });
    registry.acquire(first, { ...API, content: "type A = first again" });
    expect(live.get(API.filePath)).toBe("type A = first again");
    registry.release(first, API.filePath);
    expect(live.get(API.filePath)).toBe("type A = second");
  });

  it("lets an owner without a preference leave the other's content alone", () => {
    const { host, live } = fakeHost();
    const registry = createLibRegistry(host, { [API.filePath]: "type A = fallback" });
    const real = Symbol("real");
    const bare = Symbol("bare");
    registry.acquire(real, { ...API, content: "type A = real" });
    registry.acquire(bare, { ...API, content: null });
    expect(live.get(API.filePath)).toBe("type A = real");
    registry.release(real, API.filePath);
    expect(live.get(API.filePath)).toBe("type A = fallback");
    registry.release(bare, API.filePath);
    expect(live.has(API.filePath)).toBe(false);
  });

  it("ignores a release of a lib that was never acquired", () => {
    const { host } = fakeHost();
    expect(() => createLibRegistry(host).release(Symbol("x"), "file:///none")).not.toThrow();
  });
});
