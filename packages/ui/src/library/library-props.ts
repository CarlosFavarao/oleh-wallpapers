import type { LibraryEntry, LibraryStore, WallpaperId } from "../library-store";

export type ThumbnailUrlFor = (entry: LibraryEntry) => string | undefined;

export type LibraryProps = {
  store: LibraryStore;
  revision: number;
  activeId: WallpaperId | null;
  onOpen: (entry: LibraryEntry) => void;
  onCreate: () => void;
  onImported?: (entry: LibraryEntry) => void;
  onChange: () => void;
  thumbnailUrlFor?: ThumbnailUrlFor;
};
