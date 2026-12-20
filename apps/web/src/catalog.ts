import { type Manifest, parseManifest } from "@oleh-wallpapers/engine";
import plasmaCode from "@oleh-wallpapers/wallpapers/plasma/main.js?raw";
import plasmaManifest from "@oleh-wallpapers/wallpapers/plasma/manifest.json";
import rainCode from "@oleh-wallpapers/wallpapers/rain/main.js?raw";
import rainManifest from "@oleh-wallpapers/wallpapers/rain/manifest.json";

export type CatalogEntry = { manifest: Manifest; code: string };

const STUCK_MANIFEST = {
  apiVersion: 1,
  id: "stuck",
  name: "Stuck",
  version: "1.0.0",
  author: "Demo",
};

const STUCK_CODE = `export function main(cell, ctx) {
  if (ctx.time > 1) {
    while (true) {}
  }
  return { char: "#" };
}
`;

function entryOf(manifestJson: unknown, code: string): CatalogEntry {
  const parsed = parseManifest(manifestJson);
  if (!parsed.ok) {
    throw new Error(`Invalid bundled manifest: ${JSON.stringify(parsed.error)}`);
  }
  return { manifest: parsed.value, code };
}

export const CATALOG = {
  plasma: entryOf(plasmaManifest, plasmaCode),
  rain: entryOf(rainManifest, rainCode),
  stuck: entryOf(STUCK_MANIFEST, STUCK_CODE),
};

export type WallpaperId = keyof typeof CATALOG;

export const WALLPAPER_IDS = Object.keys(CATALOG) as WallpaperId[];

export function isWallpaperId(value: string | null): value is WallpaperId {
  return value !== null && Object.hasOwn(CATALOG, value);
}
