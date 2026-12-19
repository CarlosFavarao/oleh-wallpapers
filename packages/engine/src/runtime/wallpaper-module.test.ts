import { assert, describe, expect, it } from "vitest";
import { parseWallpaperModule } from "./wallpaper-module";

const noop = () => undefined;

describe("parseWallpaperModule", () => {
  it("accepts a cell mode module", () => {
    const result = parseWallpaperModule({ main: noop });
    assert(result.ok);
    expect(result.value.mode).toBe("cell");
    expect(result.value.setup).toBeUndefined();
    expect(result.value.resize).toBeUndefined();
  });

  it("accepts a grid mode module", () => {
    const result = parseWallpaperModule({ frame: noop });
    assert(result.ok);
    expect(result.value.mode).toBe("grid");
  });

  it("keeps optional setup and resize", () => {
    const setup = () => 1;
    const resize = () => 2;
    const result = parseWallpaperModule({ main: noop, setup, resize });
    assert(result.ok);
    expect(result.value.setup).toBe(setup);
    expect(result.value.resize).toBe(resize);
  });

  it("reads exports from a module namespace object", () => {
    const namespace = Object.freeze(
      Object.create(null, { frame: { value: noop, enumerable: true } }),
    );
    expect(parseWallpaperModule(namespace).ok).toBe(true);
  });

  it("treats an export set to undefined as absent", () => {
    expect(parseWallpaperModule({ main: noop, frame: undefined, setup: undefined }).ok).toBe(true);
  });

  it("refuses a module that exports both main and frame", () => {
    const result = parseWallpaperModule({ main: noop, frame: noop });
    assert(!result.ok);
    expect(result.error).toContain('both "main" and "frame"');
  });

  it("refuses a module that exports neither", () => {
    const result = parseWallpaperModule({ setup: noop });
    assert(!result.ok);
    expect(result.error).toContain('"main"');
    expect(result.error).toContain('"frame"');
  });

  it.each([
    ["main", { main: "x" }, 'Export "main" must be a function, got string'],
    ["frame", { frame: null }, 'Export "frame" must be a function, got null'],
    ["setup", { main: noop, setup: 3 }, 'Export "setup" must be a function, got number'],
    ["resize", { main: noop, resize: {} }, 'Export "resize" must be a function, got object'],
  ])("refuses a non-function %s", (_name, exports, message) => {
    const result = parseWallpaperModule(exports);
    assert(!result.ok);
    expect(result.error).toBe(message);
  });

  it.each([null, undefined, 3, "main"])("refuses %s as the module", (exports) => {
    expect(parseWallpaperModule(exports).ok).toBe(false);
  });
});
