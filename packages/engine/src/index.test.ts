import { expect, test } from "vitest";
import * as engine from "./index";

test("API_VERSION matches the apiVersion of the wallpaper spec", () => {
  expect(engine.API_VERSION).toBe(1);
});

test("the public api exposes exactly the runtime values the apps need", () => {
  expect(Object.keys(engine).sort()).toEqual([
    "API_VERSION",
    "DEFAULT_ALPHA_THRESHOLD",
    "DEFAULT_CELL_ASPECT",
    "DEFAULT_RAMP",
    "GlyphRenderer",
    "NODE_CATALOG",
    "WallpaperHost",
    "compileGraph",
    "encodeSprite",
    "graphRates",
    "imageToSprite",
    "outputType",
    "paramsDeclaration",
    "parseGraph",
    "parseManifest",
    "parseSprite",
    "readPackage",
    "resolveParams",
    "validateGraph",
    "writePackage",
  ]);
});
