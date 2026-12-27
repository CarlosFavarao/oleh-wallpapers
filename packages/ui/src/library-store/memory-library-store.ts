import { contentFingerprint } from "./content-fingerprint";
import type { LibraryEntry, LibraryStore, WallpaperId } from "./library-store";

function copy(entry: LibraryEntry): LibraryEntry {
  return structuredClone(entry);
}

export function createMemoryLibraryStore(initial: readonly LibraryEntry[] = []): LibraryStore {
  const entries = new Map<WallpaperId, LibraryEntry>(
    initial.map((entry) => [entry.id, copy(entry)]),
  );

  return {
    async list() {
      const newestFirst = [...entries.values()].sort((a, b) => b.updatedAt - a.updatedAt);
      return { ok: true, value: newestFirst.map(copy) };
    },
    async get(id) {
      const entry = entries.get(id);
      return { ok: true, value: entry && copy(entry) };
    },
    async put(entry) {
      entries.set(entry.id, copy(entry));
      return { ok: true, value: undefined };
    },
    async remove(id) {
      entries.delete(id);
      return { ok: true, value: undefined };
    },
    async setPreview(id, fingerprint, preview) {
      const entry = entries.get(id);
      if (!entry || contentFingerprint(entry.pkg) !== fingerprint)
        return { ok: true, value: false };
      entries.set(id, copy({ ...entry, pkg: { ...entry.pkg, preview } }));
      return { ok: true, value: true };
    },
  };
}
