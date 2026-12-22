import { parseManifest } from "@oleh-wallpapers/engine";
import { assert } from "vitest";
import { type LibraryEntry, newWallpaperId } from "./library-store";

export function entryAt(
  updatedAt: number,
  name = "Rain",
  origin: LibraryEntry["origin"] = "user",
): LibraryEntry {
  const manifest = parseManifest({
    apiVersion: 1,
    id: "rain",
    name,
    version: "1.0.0",
    author: "Me",
  });
  assert(manifest.ok, "expected the fixture manifest to be valid");
  return {
    id: newWallpaperId(),
    origin,
    updatedAt,
    pkg: { manifest: manifest.value, code: "export default {};" },
  };
}
