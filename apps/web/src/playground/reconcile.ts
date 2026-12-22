import type { LibraryEntry, WallpaperId } from "@oleh-wallpapers/ui";

export type OpenEntryView = {
  readonly id: WallpaperId;
  readonly updatedAt: number;
  readonly persisted: boolean;
};

export type Reconciliation =
  | { kind: "keep" }
  | { kind: "open-other"; entry: LibraryEntry }
  | { kind: "replace"; entry: LibraryEntry };

function entryAfterRemoval(entries: readonly LibraryEntry[]): LibraryEntry | undefined {
  return entries.find((entry) => entry.origin === "user") ?? entries[0];
}

export function reconcileOpenEntry(
  open: OpenEntryView,
  ownWrites: ReadonlySet<number>,
  entries: readonly LibraryEntry[],
): Reconciliation {
  const stored = entries.find((entry) => entry.id === open.id);
  if (!stored) {
    if (!open.persisted) return { kind: "keep" };
    const other = entryAfterRemoval(entries);
    return other ? { kind: "open-other", entry: other } : { kind: "keep" };
  }
  if (stored.updatedAt === open.updatedAt || ownWrites.has(stored.updatedAt)) {
    return { kind: "keep" };
  }
  return { kind: "replace", entry: stored };
}
