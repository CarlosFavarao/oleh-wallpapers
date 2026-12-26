import type { WallpaperPackage } from "@oleh-wallpapers/engine";
import { parseGraph, parseManifest } from "@oleh-wallpapers/engine";
import aquariumGraph from "@oleh-wallpapers/wallpapers/aquarium/graph.json";
import aquariumCode from "@oleh-wallpapers/wallpapers/aquarium/main.js?raw";
import aquariumManifest from "@oleh-wallpapers/wallpapers/aquarium/manifest.json";
import lighthouseCode from "@oleh-wallpapers/wallpapers/lighthouse/main.js?raw";
import lighthouseManifest from "@oleh-wallpapers/wallpapers/lighthouse/manifest.json";
import plasmaCode from "@oleh-wallpapers/wallpapers/plasma/main.js?raw";
import plasmaManifest from "@oleh-wallpapers/wallpapers/plasma/manifest.json";
import rainCode from "@oleh-wallpapers/wallpapers/rain/main.js?raw";
import rainManifest from "@oleh-wallpapers/wallpapers/rain/manifest.json";

export function bundledPackage(
  manifestJson: unknown,
  code: string,
  graphJson?: unknown,
): WallpaperPackage {
  const manifest = parseManifest(manifestJson);
  if (!manifest.ok) {
    throw new Error(`Invalid bundled manifest: ${JSON.stringify(manifest.error)}`);
  }
  if (graphJson === undefined) return { manifest: manifest.value, code };
  const graph = parseGraph(graphJson);
  if (!graph.ok) throw new Error(`Invalid bundled graph: ${JSON.stringify(graph.error)}`);
  return { manifest: manifest.value, code, graph: graph.value };
}

export const EXAMPLE_PACKAGES: readonly WallpaperPackage[] = [
  bundledPackage(plasmaManifest, plasmaCode),
  bundledPackage(rainManifest, rainCode),
  bundledPackage(aquariumManifest, aquariumCode, aquariumGraph),
  bundledPackage(lighthouseManifest, lighthouseCode),
];
