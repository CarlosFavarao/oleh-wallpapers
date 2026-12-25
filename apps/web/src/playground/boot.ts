import {
  createMemoryLibraryStore,
  type LibraryEntry,
  type LibraryStore,
  type LibraryStoreResult,
} from "@oleh-wallpapers/ui";
import { EXAMPLE_PACKAGES } from "../store/bundled-wallpapers";
import { createIndexedDbLibraryStore } from "../store/indexeddb-library-store";
import { seedExamples } from "../store/seed";

export type Boot = {
  readonly store: LibraryStore;
  readonly initial: LibraryEntry;
  readonly persistent: boolean;
};

async function openStore(
  store: LibraryStore,
): Promise<LibraryStoreResult<readonly LibraryEntry[]>> {
  const seeded = await seedExamples(store);
  if (!seeded.ok) return seeded;
  return store.list();
}

const FIRST_EXAMPLE_ID = `example-${EXAMPLE_PACKAGES[0]?.manifest.id}`;

function entryToOpen(entries: readonly LibraryEntry[]): LibraryEntry | undefined {
  return (
    entries.find((entry) => entry.origin === "user") ??
    entries.find((entry) => entry.id === FIRST_EXAMPLE_ID) ??
    entries[0]
  );
}

export async function bootPlayground(
  createStore: () => LibraryStore = createIndexedDbLibraryStore,
): Promise<Boot> {
  const persistentStore = createStore();
  const persistent = await openStore(persistentStore);
  if (persistent.ok) {
    const initial = entryToOpen(persistent.value);
    if (initial) return { store: persistentStore, initial, persistent: true };
  }

  const memoryStore = createMemoryLibraryStore();
  const fallback = await openStore(memoryStore);
  const initial = fallback.ok ? entryToOpen(fallback.value) : undefined;
  if (!initial) throw new Error("The bundled examples could not be loaded");
  return { store: memoryStore, initial, persistent: false };
}
