import {
  type LibraryEntry,
  type LibraryStore,
  type LibraryStoreResult,
  parseWallpaperId,
} from "@oleh-wallpapers/ui/library-store";
import { EXAMPLE_PACKAGES } from "./bundled-wallpapers";

function exampleEntries(): LibraryEntry[] {
  return EXAMPLE_PACKAGES.map((pkg, index) => {
    const id = parseWallpaperId(`example-${pkg.manifest.id}`);
    if (!id) throw new Error(`Invalid bundled example id: ${pkg.manifest.id}`);
    return { id, origin: "example", updatedAt: EXAMPLE_PACKAGES.length - index, pkg };
  });
}

export async function seedExamples(store: LibraryStore): Promise<LibraryStoreResult<void>> {
  for (const entry of exampleEntries()) {
    const result = await store.put(entry);
    if (!result.ok) return result;
  }
  return { ok: true, value: undefined };
}
