import type { Manifest, ManifestError, Result } from "@oleh-wallpapers/engine";
import { parseManifest } from "@oleh-wallpapers/engine";

export type ManifestParse = Result<Manifest, readonly ManifestError[]>;

export function validateManifestText(text: string): ManifestParse {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid JSON";
    return { ok: false, error: [{ path: "", message }] };
  }
  return parseManifest(json);
}
