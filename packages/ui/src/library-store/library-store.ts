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
  setPreview(
    id: WallpaperId,
    contentFingerprint: string,
    preview: Uint8Array<ArrayBuffer>,
  ): Promise<LibraryStoreResult<boolean>>;
}

export function newWallpaperId(): WallpaperId {
  return crypto.randomUUID() as WallpaperId;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const EXAMPLE_ID_PATTERN = /^example-[a-z0-9][a-z0-9-]{1,47}$/;

export function parseWallpaperId(text: string): WallpaperId | undefined {
  if (UUID_PATTERN.test(text) || EXAMPLE_ID_PATTERN.test(text)) return text as WallpaperId;
  return undefined;
}
