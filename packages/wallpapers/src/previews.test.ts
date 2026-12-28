import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  parseGraph,
  parseManifest,
  parseSprite,
  type Sprite,
  type WallpaperPackage,
} from "@oleh-wallpapers/engine";
import { assert, describe, expect, test } from "vitest";
import { contentFingerprint } from "../../ui/src/library-store/content-fingerprint";

const SOURCE = fileURLToPath(new URL(".", import.meta.url));
const REGENERATE = "pnpm --filter @oleh-wallpapers/wallpapers thumbnails";
const MAX_PREVIEW_BYTES = 512 * 1024;

const recorded: Record<string, string> = JSON.parse(
  readFileSync(join(SOURCE, "previews.json"), "utf8"),
);

const folders = readdirSync(SOURCE, { withFileTypes: true })
  .filter(
    (entry) =>
      entry.isDirectory() &&
      existsSync(join(SOURCE, entry.name, "manifest.json")) &&
      existsSync(join(SOURCE, entry.name, "main.js")),
  )
  .map((entry) => entry.name)
  .sort();

function readJson(...parts: string[]): unknown {
  return JSON.parse(readFileSync(join(SOURCE, ...parts), "utf8"));
}

function packageOf(name: string): WallpaperPackage {
  const manifest = parseManifest(readJson(name, "manifest.json"));
  assert(manifest.ok, `${name}: invalid manifest`);
  const code = readFileSync(join(SOURCE, name, "main.js"), "utf8");
  const graphPath = join(SOURCE, name, "graph.json");
  const graph = existsSync(graphPath) ? parseGraph(readJson(name, "graph.json")) : null;
  assert(!graph || graph.ok, `${name}: invalid graph`);
  const spriteDirectory = join(SOURCE, name, "sprites");
  const sprites: Sprite[] = existsSync(spriteDirectory)
    ? readdirSync(spriteDirectory)
        .filter((file) => file.endsWith(".json"))
        .sort()
        .map((file) => {
          const spriteName = file.slice(0, -".json".length);
          const parsed = parseSprite(spriteName, readJson(name, "sprites", file));
          assert(parsed.ok, `${name}: invalid sprite ${spriteName}`);
          return parsed.value;
        })
    : [];
  return {
    manifest: manifest.value,
    code,
    ...(graph?.ok && { graph: graph.value }),
    ...(sprites.length > 0 && { sprites }),
  };
}

test("finds the bundled wallpapers", () => {
  expect(folders).toEqual([
    "aquarium",
    "braille-plasma",
    "clock",
    "deep-rain",
    "flow-field",
    "lava-lamp",
    "lighthouse",
    "plasma",
    "rain",
    "starfield",
  ]);
});

describe.each(folders)("%s", (name) => {
  test("has a WebP preview within the size limit", () => {
    const previewPath = join(SOURCE, name, "preview.webp");
    expect(existsSync(previewPath), `${name} has no preview.webp. Run: ${REGENERATE}`).toBe(true);
    const bytes = readFileSync(previewPath);
    expect(bytes.subarray(0, 4).toString("latin1")).toBe("RIFF");
    expect(bytes.subarray(8, 12).toString("latin1")).toBe("WEBP");
    expect(bytes.byteLength).toBeLessThanOrEqual(MAX_PREVIEW_BYTES);
  });

  test("has a preview that matches its code, graph, sprites and params", () => {
    expect(
      recorded[name],
      `The preview of ${name} is out of date: its code, graph, sprites or params changed. Run: ${REGENERATE}`,
    ).toBe(contentFingerprint(packageOf(name)));
  });
});
