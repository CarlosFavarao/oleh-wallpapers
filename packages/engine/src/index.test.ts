import { expect, test } from "vitest";
import * as engine from "./index";

test("API_VERSION matches the apiVersion of the wallpaper spec", () => {
  expect(engine.API_VERSION).toBe(1);
});

test("the public api exposes exactly the runtime values the apps need", () => {
  expect(Object.keys(engine).sort()).toEqual([
    "API_VERSION",
    "GlyphRenderer",
    "NODE_CATALOG",
    "WallpaperHost",
    "compileGraph",
    "graphRates",
    "outputType",
    "paramsDeclaration",
    "parseGraph",
    "parseManifest",
    "readPackage",
    "resolveParams",
    "validateGraph",
    "writePackage",
  ]);
});
