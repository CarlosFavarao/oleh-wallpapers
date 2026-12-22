import type { WallpaperPackage } from "@oleh-wallpapers/engine";
import { parseManifest } from "@oleh-wallpapers/engine";
import plasmaCode from "@oleh-wallpapers/wallpapers/plasma/main.js?raw";
import plasmaManifest from "@oleh-wallpapers/wallpapers/plasma/manifest.json";
import rainCode from "@oleh-wallpapers/wallpapers/rain/main.js?raw";
import rainManifest from "@oleh-wallpapers/wallpapers/rain/manifest.json";

export function bundledPackage(manifestJson: unknown, code: string): WallpaperPackage {
  const manifest = parseManifest(manifestJson);
  if (!manifest.ok) {
    throw new Error(`Invalid bundled manifest: ${JSON.stringify(manifest.error)}`);
  }
  return { manifest: manifest.value, code };
}

export const EXAMPLE_PACKAGES: readonly WallpaperPackage[] = [
  bundledPackage(plasmaManifest, plasmaCode),
  bundledPackage(rainManifest, rainCode),
];
