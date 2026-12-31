import type { WallpaperPackage } from "@oleh-wallpapers/engine";

const encoder = new TextEncoder();

function textBytes(text: string): number {
  return encoder.encode(text).byteLength;
}

export function otherPackageBytes(pkg: WallpaperPackage): number {
  return (
    textBytes(JSON.stringify(pkg.manifest, null, 2)) +
    textBytes(pkg.code) +
    (pkg.graph ? textBytes(JSON.stringify(pkg.graph, null, 2)) : 0) +
    (pkg.preview?.byteLength ?? 0) +
    (pkg.readme === undefined ? 0 : textBytes(pkg.readme))
  );
}
