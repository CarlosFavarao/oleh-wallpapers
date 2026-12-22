import type { Manifest } from "@oleh-wallpapers/engine";

const MAX_ID_LENGTH = 48;
const MAX_NAME_LENGTH = 60;

function truncatedWith(base: string, suffix: string, max: number): string {
  const room = max - suffix.length;
  let kept = "";
  for (const codePoint of base) {
    if (kept.length + codePoint.length > room) break;
    kept += codePoint;
  }
  return kept + suffix;
}

export function withFreeIdentity(
  manifest: Manifest,
  takenIds: ReadonlySet<string>,
  nameSuffix: "numbered" | "copy",
): Manifest {
  let attempt = 2;
  let id = truncatedWith(manifest.id, `-${attempt}`, MAX_ID_LENGTH);
  while (takenIds.has(id)) {
    attempt += 1;
    id = truncatedWith(manifest.id, `-${attempt}`, MAX_ID_LENGTH);
  }
  const suffix = nameSuffix === "copy" ? " (copy)" : ` (${attempt})`;
  return { ...manifest, id, name: truncatedWith(manifest.name, suffix, MAX_NAME_LENGTH) };
}
