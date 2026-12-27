import {
  type Graph,
  parseManifest,
  parseSprite,
  type WallpaperPackage,
} from "@oleh-wallpapers/engine";
import { assert, expect, test } from "vitest";
import { contentFingerprint } from "./content-fingerprint";

function manifestWith(extra: Record<string, unknown> = {}, name = "Rain") {
  const parsed = parseManifest({
    apiVersion: 1,
    id: "rain",
    name,
    version: "1.0.0",
    author: "Me",
    ...extra,
  });
  assert(parsed.ok, "expected a valid manifest");
  return parsed.value;
}

function packageOf(code: string, extra: Record<string, unknown> = {}, name?: string) {
  return { manifest: manifestWith(extra, name), code } satisfies WallpaperPackage;
}

test("the same content gives the same fingerprint", () => {
  expect(contentFingerprint(packageOf("a"))).toBe(contentFingerprint(packageOf("a")));
});

test("code, render settings and saved params change the fingerprint", () => {
  const base = contentFingerprint(packageOf("a"));
  expect(contentFingerprint(packageOf("b"))).not.toBe(base);
  expect(contentFingerprint(packageOf("a", { render: { foreground: "#ff0000" } }))).not.toBe(base);
  const withParam = (value: number) =>
    packageOf("a", {
      params: {
        speed: { type: "number", label: "Speed", default: value, min: 0, max: 10, step: 1 },
      },
    });
  expect(contentFingerprint(withParam(1))).not.toBe(contentFingerprint(withParam(2)));
});

test("fields that do not change the picture keep the fingerprint", () => {
  const base = contentFingerprint(packageOf("a"));
  expect(contentFingerprint(packageOf("a", { version: "2.0.0" }, "Renamed"))).toBe(base);
});

test("the key order of a param does not matter", () => {
  const forward = packageOf("a", {
    params: { speed: { type: "number", label: "Speed", default: 1, min: 0, max: 10, step: 1 } },
  });
  const reversed = packageOf("a", {
    params: { speed: { step: 1, max: 10, min: 0, default: 1, label: "Speed", type: "number" } },
  });
  expect(contentFingerprint(forward)).toBe(contentFingerprint(reversed));
});

test("the graph is part of the fingerprint", () => {
  const graph: Graph = { nodes: [], edges: [], groups: [] } as unknown as Graph;
  const plain = packageOf("a");
  expect(contentFingerprint({ ...plain, graph })).not.toBe(contentFingerprint(plain));
});

test("changing a sprite changes the fingerprint", () => {
  const sprite = (char: string) => {
    const parsed = parseSprite("fish", {
      spriteVersion: 1,
      width: 1,
      height: 1,
      chars: [char],
      fg: ["ff9f43"],
    });
    assert(parsed.ok, "expected a valid sprite");
    return parsed.value;
  };
  const withSprite = (char: string) => ({ ...packageOf("a"), sprites: [sprite(char)] });
  expect(contentFingerprint(withSprite(">"))).not.toBe(contentFingerprint(packageOf("a")));
  expect(contentFingerprint(withSprite(">"))).not.toBe(contentFingerprint(withSprite("<")));
  expect(contentFingerprint(withSprite(">"))).toBe(contentFingerprint(withSprite(">")));
});
