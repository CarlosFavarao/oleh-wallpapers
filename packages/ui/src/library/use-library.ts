import {
  compileGraph,
  type PackageError,
  readPackage,
  type WallpaperPackage,
  writePackage,
} from "@oleh-wallpapers/engine";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  type LibraryEntry,
  type LibraryStore,
  type LibraryStoreError,
  type LibraryStoreResult,
  newWallpaperId,
} from "../library-store";
import { decodePreviewUrl, type PreviewDecoder } from "./decode-preview";
import { downloadBytes } from "./download";
import type { ThumbnailUrlFor } from "./library-props";
import { type LibraryNotice, storeNotice } from "./store-notice";
import { withFreeIdentity } from "./unique-manifest";

export const UNDO_WINDOW_MS = 6000;
const MAX_PACKAGE_BYTES = 5 * 1024 * 1024;

export type CollisionChoice = "replace" | "keep" | "cancel";
export type PendingCollision = { pkg: WallpaperPackage; existing: LibraryEntry };

export type Library = {
  entries: readonly LibraryEntry[];
  notices: readonly LibraryNotice[];
  dismissNotices: () => void;
  collision: PendingCollision | null;
  resolveCollision: (choice: CollisionChoice) => Promise<void>;
  removed: LibraryEntry | null;
  importFile: (file: File) => Promise<void>;
  exportEntry: (entry: LibraryEntry) => Promise<void>;
  duplicate: (entry: LibraryEntry) => Promise<void>;
  remove: (entry: LibraryEntry) => Promise<void>;
  undoRemove: () => Promise<void>;
};

function withCompiledGraph(pkg: WallpaperPackage): WallpaperPackage {
  if (!pkg.graph) return pkg;
  const spriteNames = (pkg.sprites ?? []).map((sprite) => sprite.name);
  const compiled = compileGraph(pkg.graph, pkg.manifest, spriteNames);
  return compiled.ok ? { ...pkg, code: compiled.value } : pkg;
}

function packageNotices(title: string, errors: readonly PackageError[]): LibraryNotice[] {
  return errors.map((error) => ({
    title,
    message: `${error.file ?? "package"}: ${error.message}`,
  }));
}

export type LibraryOptions = {
  thumbnailUrlFor?: ThumbnailUrlFor | undefined;
  decode?: PreviewDecoder | undefined;
  onImported?: ((entry: LibraryEntry) => void) | undefined;
};

export function useLibrary(
  store: LibraryStore,
  revision: number,
  onChange: () => void,
  { thumbnailUrlFor, decode = decodePreviewUrl, onImported }: LibraryOptions = {},
): Library {
  const [entries, setEntries] = useState<readonly LibraryEntry[]>([]);
  const [loadNotice, setLoadNotice] = useState<LibraryNotice | null>(null);
  const [actionNotices, setActionNotices] = useState<readonly LibraryNotice[]>([]);
  const [collision, setCollisionState] = useState<PendingCollision | null>(null);
  const [removed, setRemovedState] = useState<LibraryEntry | null>(null);
  const collisionRef = useRef<PendingCollision | null>(null);
  const removedRef = useRef<LibraryEntry | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onImportedRef = useRef(onImported);
  onImportedRef.current = onImported;

  const setCollision = useCallback((next: PendingCollision | null) => {
    collisionRef.current = next;
    setCollisionState(next);
  }, []);

  const setRemoved = useCallback((next: LibraryEntry | null) => {
    removedRef.current = next;
    setRemovedState(next);
  }, []);

  const enqueue = useCallback((task: () => Promise<void>) => {
    const run = queue.current.then(task);
    queue.current = run.catch(() => undefined);
    return run;
  }, []);

  const applyList = useCallback((result: LibraryStoreResult<readonly LibraryEntry[]>) => {
    if (result.ok) {
      setEntries(result.value);
      setLoadNotice(null);
    } else {
      setLoadNotice(storeNotice(result.error));
    }
  }, []);

  const reload = useCallback(async () => applyList(await store.list()), [store, applyList]);

  const currentRevision = useRef(revision);
  currentRevision.current = revision;

  useEffect(() => {
    let live = true;
    const requested = revision;
    store.list().then((result) => {
      if (live && currentRevision.current === requested) applyList(result);
    });
    return () => {
      live = false;
    };
  }, [store, revision, applyList]);

  useEffect(() => () => clearTimeout(undoTimer.current), []);

  const fail = useCallback((result: { ok: false; error: LibraryStoreError }) => {
    setActionNotices([storeNotice(result.error)]);
  }, []);

  const save = useCallback(
    async (entry: LibraryEntry): Promise<LibraryEntry | null> => {
      const result = await store.put(entry);
      if (!result.ok) {
        fail(result);
        return null;
      }
      onChangeRef.current();
      await reload();
      return entry;
    },
    [store, reload, fail],
  );

  const saveAsNew = useCallback(
    (pkg: WallpaperPackage) =>
      save({ id: newWallpaperId(), origin: "user", updatedAt: Date.now(), pkg }),
    [save],
  );

  const saveWithFreeIdentity = useCallback(
    async (pkg: WallpaperPackage, nameSuffix: "numbered" | "copy") => {
      const listed = await store.list();
      if (!listed.ok) {
        fail(listed);
        return null;
      }
      const takenIds = new Set(listed.value.map((entry) => entry.pkg.manifest.id));
      const manifest = withFreeIdentity(pkg.manifest, takenIds, nameSuffix);
      return saveAsNew({ ...pkg, manifest });
    },
    [store, fail, saveAsNew],
  );

  const finishImport = useCallback(
    (entry: LibraryEntry | null) => {
      if (!entry) return;
      clearTimeout(undoTimer.current);
      setRemoved(null);
      onImportedRef.current?.(entry);
    },
    [setRemoved],
  );

  const importFile = useCallback(
    (file: File) =>
      enqueue(async () => {
        if (collisionRef.current) return;
        setActionNotices([]);
        const title = `Could not import ${file.name}`;
        if (file.size > MAX_PACKAGE_BYTES) {
          setActionNotices([{ title, message: "package is larger than the 5 MB limit" }]);
          return;
        }
        let bytes: Uint8Array;
        try {
          bytes = new Uint8Array(await file.arrayBuffer());
        } catch (error) {
          const detail = error instanceof Error ? error.message : "the file could not be read";
          setActionNotices([{ title, message: `${file.name}: ${detail}` }]);
          return;
        }
        const read = readPackage(bytes);
        if (!read.ok) {
          setActionNotices(packageNotices(title, read.error));
          return;
        }
        const pkg = withCompiledGraph(read.value);
        const listed = await store.list();
        if (!listed.ok) return fail(listed);
        const sameId = listed.value.filter((entry) => entry.pkg.manifest.id === pkg.manifest.id);
        const userEntry = sameId.find((entry) => entry.origin === "user");
        if (userEntry) setCollision({ pkg, existing: userEntry });
        else if (sameId.length > 0) finishImport(await saveWithFreeIdentity(pkg, "numbered"));
        else finishImport(await saveAsNew(pkg));
      }),
    [enqueue, store, fail, setCollision, saveAsNew, saveWithFreeIdentity, finishImport],
  );

  const resolveCollision = useCallback(
    (choice: CollisionChoice) =>
      enqueue(async () => {
        const pending = collisionRef.current;
        if (!pending) return;
        setCollision(null);
        if (choice === "replace") {
          finishImport(
            await save({
              id: pending.existing.id,
              origin: "user",
              updatedAt: Date.now(),
              pkg: pending.pkg,
            }),
          );
        } else if (choice === "keep") {
          finishImport(await saveWithFreeIdentity(pending.pkg, "numbered"));
        }
      }),
    [enqueue, setCollision, save, saveWithFreeIdentity, finishImport],
  );

  const thumbnailUrlForRef = useRef(thumbnailUrlFor);
  thumbnailUrlForRef.current = thumbnailUrlFor;

  const exportEntry = useCallback(
    async (entry: LibraryEntry) => {
      const url = entry.pkg.preview ? undefined : thumbnailUrlForRef.current?.(entry);
      const preview = url ? await decode(url) : undefined;
      const written = writePackage(preview ? { ...entry.pkg, preview } : entry.pkg);
      if (!written.ok) {
        setActionNotices(
          packageNotices(`Could not export ${entry.pkg.manifest.name}`, written.error),
        );
        return;
      }
      setActionNotices([]);
      downloadBytes(written.value, `${entry.pkg.manifest.id}-${entry.pkg.manifest.version}.oleh`);
    },
    [decode],
  );

  const duplicate = useCallback(
    (entry: LibraryEntry) =>
      enqueue(async () => {
        setActionNotices([]);
        await saveWithFreeIdentity(entry.pkg, "copy");
      }),
    [enqueue, saveWithFreeIdentity],
  );

  const remove = useCallback(
    (entry: LibraryEntry) =>
      enqueue(async () => {
        if (entry.origin !== "user") return;
        setActionNotices([]);
        const result = await store.remove(entry.id);
        if (!result.ok) return fail(result);
        clearTimeout(undoTimer.current);
        setRemoved(entry);
        undoTimer.current = setTimeout(() => setRemoved(null), UNDO_WINDOW_MS);
        onChangeRef.current();
        await reload();
      }),
    [enqueue, store, reload, fail, setRemoved],
  );

  const undoRemove = useCallback(
    () =>
      enqueue(async () => {
        const entry = removedRef.current;
        if (!entry) return;
        clearTimeout(undoTimer.current);
        setRemoved(null);
        const listed = await store.list();
        if (!listed.ok) return fail(listed);
        const taken = listed.value.map((other) => other.pkg.manifest.id);
        const clashes = taken.includes(entry.pkg.manifest.id);
        const manifest = clashes
          ? withFreeIdentity(entry.pkg.manifest, new Set(taken), "numbered")
          : entry.pkg.manifest;
        await save({ ...entry, pkg: { ...entry.pkg, manifest } });
      }),
    [enqueue, store, fail, save, setRemoved],
  );

  const notices = loadNotice ? [loadNotice, ...actionNotices] : actionNotices;

  return {
    entries,
    notices,
    dismissNotices: () => {
      setLoadNotice(null);
      setActionNotices([]);
    },
    collision,
    resolveCollision,
    removed,
    importFile,
    exportEntry,
    duplicate,
    remove,
    undoRemove,
  };
}
