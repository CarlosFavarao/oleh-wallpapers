import type { LibraryEntry, LibraryStore, LibraryStoreError } from "@oleh-wallpapers/ui";
import { createDebouncer } from "./debounce";
import { type Draft, draftEntry } from "./draft";

export const AUTOSAVE_DELAY_MS = 600;

type SaveRequest = { draft: Draft; edits: number; session: number };

export type SavedReport = { entry: LibraryEntry; edits: number; session: number };

export type AutosaveOptions = {
  store: LibraryStore;
  now: () => number;
  delayMs?: number;
  onWriting: (updatedAt: number) => void;
  onSaved: (report: SavedReport) => void;
  onFailed: (error: LibraryStoreError) => void;
  onManifestDropped: (name: string) => void;
};

export type Autosave = {
  schedule: (draft: Draft, edits: number, session: number) => void;
  flush: () => void;
  cancel: () => void;
};

export function createAutosave({
  store,
  now,
  delayMs = AUTOSAVE_DELAY_MS,
  onWriting,
  onSaved,
  onFailed,
  onManifestDropped,
}: AutosaveOptions): Autosave {
  let latest: SaveRequest | undefined;

  const persist = async ({ draft, edits, session }: SaveRequest) => {
    const entry = draftEntry(draft, now());
    onWriting(entry.updatedAt);
    const result = await store.put(entry);
    if (result.ok) onSaved({ entry, edits, session });
    else onFailed(result.error);
  };

  const debouncer = createDebouncer<SaveRequest>(delayMs, (request) => {
    if (request.draft.manifestErrors.length > 0) return;
    latest = undefined;
    void persist(request);
  });

  return {
    schedule(draft, edits, session) {
      latest = { draft, edits, session };
      debouncer.schedule(latest);
    },
    flush() {
      const request = latest;
      latest = undefined;
      debouncer.cancel();
      if (!request) return;
      if (request.draft.manifestErrors.length > 0) {
        onManifestDropped(request.draft.manifest.name);
      }
      void persist(request);
    },
    cancel() {
      latest = undefined;
      debouncer.cancel();
    },
  };
}
