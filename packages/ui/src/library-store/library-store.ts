import type { Result, WallpaperPackage } from "@oleh-wallpapers/engine";

export type WallpaperId = string & { readonly __brand: "WallpaperId" };

export type LibraryEntry = {
  readonly id: WallpaperId;
  readonly origin: "example" | "user";
  readonly updatedAt: number;
  readonly pkg: WallpaperPackage;
};

export type LibraryStoreError = {
  readonly kind: "unavailable" | "quota" | "corrupt";
  readonly message: string;
};

export type LibraryStoreResult<T> = Result<T, LibraryStoreError>;

export interface LibraryStore {
  list(): Promise<LibraryStoreResult<readonly LibraryEntry[]>>;
  get(id: WallpaperId): Promise<LibraryStoreResult<LibraryEntry | undefined>>;
  put(entry: LibraryEntry): Promise<LibraryStoreResult<void>>;
  remove(id: WallpaperId): Promise<LibraryStoreResult<void>>;
}

export function newWallpaperId(): WallpaperId {
  return crypto.randomUUID() as WallpaperId;
}
