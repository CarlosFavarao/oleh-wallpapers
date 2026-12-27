import {
  type LibraryEntry,
  type LibraryStore,
  type LibraryStoreResult,
  parseWallpaperId,
} from "@oleh-wallpapers/ui/library-store";
import { type BundledExample, EXAMPLES } from "./bundled-wallpapers";

function exampleId(example: BundledExample): string {
  return `example-${example.id}`;
}

export const FIRST_EXAMPLE_ID = EXAMPLES[0] && exampleId(EXAMPLES[0]);

function exampleEntry(example: BundledExample, index: number): LibraryEntry {
  const id = parseWallpaperId(exampleId(example));
  if (!id) throw new Error(`Invalid bundled example id: ${example.id}`);
  return { id, origin: "example", updatedAt: EXAMPLES.length - index, pkg: example.load() };
}

export async function seedExamples(store: LibraryStore): Promise<LibraryStoreResult<void>> {
  for (const [index, example] of EXAMPLES.entries()) {
    const result = await store.put(exampleEntry(example, index));
    if (!result.ok) return result;
  }
  return { ok: true, value: undefined };
}
