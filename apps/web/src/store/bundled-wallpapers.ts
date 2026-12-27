import type { Sprite, WallpaperPackage } from "@oleh-wallpapers/engine";
import { parseGraph, parseManifest, parseSprite } from "@oleh-wallpapers/engine";
import aquariumGraph from "@oleh-wallpapers/wallpapers/aquarium/graph.json";
import aquariumCode from "@oleh-wallpapers/wallpapers/aquarium/main.js?raw";
import aquariumManifest from "@oleh-wallpapers/wallpapers/aquarium/manifest.json";
import lighthouseCode from "@oleh-wallpapers/wallpapers/lighthouse/main.js?raw";
import lighthouseManifest from "@oleh-wallpapers/wallpapers/lighthouse/manifest.json";
import plasmaCode from "@oleh-wallpapers/wallpapers/plasma/main.js?raw";
import plasmaManifest from "@oleh-wallpapers/wallpapers/plasma/manifest.json";
import rainCode from "@oleh-wallpapers/wallpapers/rain/main.js?raw";
import rainManifest from "@oleh-wallpapers/wallpapers/rain/manifest.json";

const aquariumSprites = import.meta.glob<unknown>(
  "../../../../packages/wallpapers/src/aquarium/sprites/*.json",
  { eager: true, import: "default" },
);

function spriteName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1, -".json".length);
}

function parseBundledSprites(files: Readonly<Record<string, unknown>>): Sprite[] {
  return Object.entries(files)
    .map(([path, json]) => {
      const sprite = parseSprite(spriteName(path), json);
      if (!sprite.ok) throw new Error(`Invalid bundled sprite: ${JSON.stringify(sprite.error)}`);
      return sprite.value;
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function bundledPackage(
  manifestJson: unknown,
  code: string,
  graphJson?: unknown,
  spriteFiles: Readonly<Record<string, unknown>> = {},
): WallpaperPackage {
  const manifest = parseManifest(manifestJson);
  if (!manifest.ok) {
    throw new Error(`Invalid bundled manifest: ${JSON.stringify(manifest.error)}`);
  }
  const sprites = parseBundledSprites(spriteFiles);
  const withSprites = sprites.length > 0 ? { sprites } : {};
  if (graphJson === undefined) return { manifest: manifest.value, code, ...withSprites };
  const graph = parseGraph(graphJson);
  if (!graph.ok) throw new Error(`Invalid bundled graph: ${JSON.stringify(graph.error)}`);
  return { manifest: manifest.value, code, graph: graph.value, ...withSprites };
}

function once<T>(make: () => T): () => T {
  let made: { value: T } | null = null;
  return () => {
    made ??= { value: make() };
    return made.value;
  };
}

export type BundledExample = {
  readonly id: string;
  readonly load: () => WallpaperPackage;
};

export const EXAMPLES: readonly BundledExample[] = [
  { id: plasmaManifest.id, load: once(() => bundledPackage(plasmaManifest, plasmaCode)) },
  { id: rainManifest.id, load: once(() => bundledPackage(rainManifest, rainCode)) },
  {
    id: aquariumManifest.id,
    load: once(() =>
      bundledPackage(aquariumManifest, aquariumCode, aquariumGraph, aquariumSprites),
    ),
  },
  {
    id: lighthouseManifest.id,
    load: once(() => bundledPackage(lighthouseManifest, lighthouseCode)),
  },
];
