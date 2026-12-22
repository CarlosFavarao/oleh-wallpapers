import type { LibraryEntry, LibraryStore, WallpaperId } from "../library-store";

export type LibraryProps = {
  store: LibraryStore;
  revision: number;
  activeId: WallpaperId | null;
  onOpen: (entry: LibraryEntry) => void;
  onCreate: () => void;
  onChange: () => void;
};
