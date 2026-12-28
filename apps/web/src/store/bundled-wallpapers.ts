import type { Sprite, WallpaperPackage } from "@oleh-wallpapers/engine";
import { parseGraph, parseManifest, parseSprite } from "@oleh-wallpapers/engine";
import aquariumGraph from "@oleh-wallpapers/wallpapers/aquarium/graph.json";
import aquariumCode from "@oleh-wallpapers/wallpapers/aquarium/main.js?raw";
import aquariumManifest from "@oleh-wallpapers/wallpapers/aquarium/manifest.json";
import aquariumPreviewUrl from "@oleh-wallpapers/wallpapers/aquarium/preview.webp?url";
import braillePlasmaCode from "@oleh-wallpapers/wallpapers/braille-plasma/main.js?raw";
import braillePlasmaManifest from "@oleh-wallpapers/wallpapers/braille-plasma/manifest.json";
import braillePlasmaPreviewUrl from "@oleh-wallpapers/wallpapers/braille-plasma/preview.webp?url";
import clockCode from "@oleh-wallpapers/wallpapers/clock/main.js?raw";
import clockManifest from "@oleh-wallpapers/wallpapers/clock/manifest.json";
import clockPreviewUrl from "@oleh-wallpapers/wallpapers/clock/preview.webp?url";
import deepRainCode from "@oleh-wallpapers/wallpapers/deep-rain/main.js?raw";
import deepRainManifest from "@oleh-wallpapers/wallpapers/deep-rain/manifest.json";
import deepRainPreviewUrl from "@oleh-wallpapers/wallpapers/deep-rain/preview.webp?url";
import flowFieldCode from "@oleh-wallpapers/wallpapers/flow-field/main.js?raw";
import flowFieldManifest from "@oleh-wallpapers/wallpapers/flow-field/manifest.json";
import flowFieldPreviewUrl from "@oleh-wallpapers/wallpapers/flow-field/preview.webp?url";
import lavaLampCode from "@oleh-wallpapers/wallpapers/lava-lamp/main.js?raw";
import lavaLampManifest from "@oleh-wallpapers/wallpapers/lava-lamp/manifest.json";
import lavaLampPreviewUrl from "@oleh-wallpapers/wallpapers/lava-lamp/preview.webp?url";
import lighthouseCode from "@oleh-wallpapers/wallpapers/lighthouse/main.js?raw";
import lighthouseManifest from "@oleh-wallpapers/wallpapers/lighthouse/manifest.json";
import lighthousePreviewUrl from "@oleh-wallpapers/wallpapers/lighthouse/preview.webp?url";
import plasmaCode from "@oleh-wallpapers/wallpapers/plasma/main.js?raw";
import plasmaManifest from "@oleh-wallpapers/wallpapers/plasma/manifest.json";
import plasmaPreviewUrl from "@oleh-wallpapers/wallpapers/plasma/preview.webp?url";
import rainCode from "@oleh-wallpapers/wallpapers/rain/main.js?raw";
import rainManifest from "@oleh-wallpapers/wallpapers/rain/manifest.json";
import rainPreviewUrl from "@oleh-wallpapers/wallpapers/rain/preview.webp?url";
import starfieldCode from "@oleh-wallpapers/wallpapers/starfield/main.js?raw";
import starfieldManifest from "@oleh-wallpapers/wallpapers/starfield/manifest.json";
import starfieldPreviewUrl from "@oleh-wallpapers/wallpapers/starfield/preview.webp?url";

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
  readonly previewUrl: string;
  readonly load: () => WallpaperPackage;
};

export const EXAMPLES: readonly BundledExample[] = [
  {
    id: plasmaManifest.id,
    previewUrl: plasmaPreviewUrl,
    load: once(() => bundledPackage(plasmaManifest, plasmaCode)),
  },
  {
    id: rainManifest.id,
    previewUrl: rainPreviewUrl,
    load: once(() => bundledPackage(rainManifest, rainCode)),
  },
  {
    id: aquariumManifest.id,
    previewUrl: aquariumPreviewUrl,
    load: once(() =>
      bundledPackage(aquariumManifest, aquariumCode, aquariumGraph, aquariumSprites),
    ),
  },
  {
    id: lighthouseManifest.id,
    previewUrl: lighthousePreviewUrl,
    load: once(() => bundledPackage(lighthouseManifest, lighthouseCode)),
  },
  {
    id: clockManifest.id,
    previewUrl: clockPreviewUrl,
    load: once(() => bundledPackage(clockManifest, clockCode)),
  },
  {
    id: braillePlasmaManifest.id,
    previewUrl: braillePlasmaPreviewUrl,
    load: once(() => bundledPackage(braillePlasmaManifest, braillePlasmaCode)),
  },
  {
    id: flowFieldManifest.id,
    previewUrl: flowFieldPreviewUrl,
    load: once(() => bundledPackage(flowFieldManifest, flowFieldCode)),
  },
  {
    id: deepRainManifest.id,
    previewUrl: deepRainPreviewUrl,
    load: once(() => bundledPackage(deepRainManifest, deepRainCode)),
  },
  {
    id: starfieldManifest.id,
    previewUrl: starfieldPreviewUrl,
    load: once(() => bundledPackage(starfieldManifest, starfieldCode)),
  },
  {
    id: lavaLampManifest.id,
    previewUrl: lavaLampPreviewUrl,
    load: once(() => bundledPackage(lavaLampManifest, lavaLampCode)),
  },
];
