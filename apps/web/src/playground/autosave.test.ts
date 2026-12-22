import { parseManifest } from "@oleh-wallpapers/engine";
import {
  createMemoryLibraryStore,
  type LibraryEntry,
  type LibraryStore,
  type WallpaperId,
} from "@oleh-wallpapers/ui";
import { afterEach, assert, beforeEach, expect, test, vi } from "vitest";
import { createAutosave } from "./autosave";
import { draftFromEntry } from "./draft";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function entry(): LibraryEntry {
  const manifest = parseManifest({
    apiVersion: 1,
    id: "mine",
    name: "Mine",
    version: "1.0.0",
    author: "Oleh",
  });
  assert(manifest.ok);
  return {
    id: "entry" as WallpaperId,
    origin: "user",
    updatedAt: 1,
    pkg: { manifest: manifest.value, code: "export function main() {}" },
  };
}

const INVALID = [{ path: "id", message: "bad" }];

function setup(store: LibraryStore = createMemoryLibraryStore()) {
  const onWriting = vi.fn();
  const onSaved = vi.fn();
  const onFailed = vi.fn();
  const onManifestDropped = vi.fn();
  const autosave = createAutosave({
    store,
    now: () => 1234,
    onWriting,
    onSaved,
    onFailed,
    onManifestDropped,
  });
  return { store, autosave, onWriting, onSaved, onFailed, onManifestDropped };
}

async function stored(store: LibraryStore) {
  const result = await store.get("entry" as WallpaperId);
  assert(result.ok);
  return result.value;
}

test("saves 600 ms after the last edit with a new updatedAt", async () => {
  const { store, autosave, onSaved, onWriting } = setup();
  const draft = draftFromEntry(entry());
  autosave.schedule({ ...draft, code: "one" }, 1, 0);
  await vi.advanceTimersByTimeAsync(500);
  autosave.schedule({ ...draft, code: "two" }, 2, 0);
  await vi.advanceTimersByTimeAsync(599);
  expect(onSaved).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(onSaved).toHaveBeenCalledOnce();
  expect(onWriting).toHaveBeenCalledWith(1234);
  const saved = await stored(store);
  expect(saved?.pkg.code).toBe("two");
  expect(saved?.updatedAt).toBe(1234);
  expect(onSaved.mock.calls[0]?.[0]).toMatchObject({ edits: 2, session: 0 });
});

test("does not save on the timer while the manifest is invalid", async () => {
  const { store, autosave, onSaved } = setup();
  autosave.schedule({ ...draftFromEntry(entry()), manifestErrors: INVALID }, 1, 0);
  await vi.advanceTimersByTimeAsync(2000);
  expect(onSaved).not.toHaveBeenCalled();
  expect(await stored(store)).toBeUndefined();
});

test("leaving with an invalid manifest saves the code with the last valid manifest and says so", async () => {
  const { store, autosave, onManifestDropped } = setup();
  autosave.schedule({ ...draftFromEntry(entry()), code: "kept", manifestErrors: INVALID }, 1, 0);
  await vi.advanceTimersByTimeAsync(2000);
  autosave.flush();
  await vi.advanceTimersByTimeAsync(0);
  expect(onManifestDropped).toHaveBeenCalledWith("Mine");
  const saved = await stored(store);
  expect(saved?.pkg.code).toBe("kept");
  expect(saved?.pkg.manifest.id).toBe("mine");
});

test("reports a store error", async () => {
  const failing: LibraryStore = {
    ...createMemoryLibraryStore(),
    put: async () => ({ ok: false, error: { kind: "quota", message: "Full." } }),
  };
  const { autosave, onSaved, onFailed } = setup(failing);
  autosave.schedule(draftFromEntry(entry()), 1, 0);
  await vi.advanceTimersByTimeAsync(600);
  expect(onSaved).not.toHaveBeenCalled();
  expect(onFailed).toHaveBeenCalledWith({ kind: "quota", message: "Full." });
});

test("flush saves the pending edit immediately, once", async () => {
  const { autosave, onSaved } = setup();
  autosave.schedule(draftFromEntry(entry()), 1, 0);
  autosave.flush();
  autosave.flush();
  await vi.advanceTimersByTimeAsync(1000);
  expect(onSaved).toHaveBeenCalledOnce();
});

test("cancel drops the pending edit", async () => {
  const { store, autosave, onSaved } = setup();
  autosave.schedule(draftFromEntry(entry()), 1, 0);
  autosave.cancel();
  autosave.flush();
  await vi.advanceTimersByTimeAsync(1000);
  expect(onSaved).not.toHaveBeenCalled();
  expect(await stored(store)).toBeUndefined();
});
