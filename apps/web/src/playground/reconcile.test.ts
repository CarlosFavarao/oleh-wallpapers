import { parseManifest } from "@oleh-wallpapers/engine";
import type { LibraryEntry, WallpaperId } from "@oleh-wallpapers/ui";
import { assert, expect, test } from "vitest";
import { reconcileOpenEntry } from "./reconcile";

function entry(id: string, origin: LibraryEntry["origin"], updatedAt: number): LibraryEntry {
  const manifest = parseManifest({
    apiVersion: 1,
    id: "any",
    name: "Any",
    version: "1.0.0",
    author: "Oleh",
  });
  assert(manifest.ok);
  return {
    id: id as WallpaperId,
    origin,
    updatedAt,
    pkg: { manifest: manifest.value, code: "" },
  };
}

const OPEN = { id: "mine" as WallpaperId, updatedAt: 10, persisted: true };
const EXAMPLE = entry("example-plasma", "example", 0);

test("keeps the open entry when the store matches", () => {
  expect(reconcileOpenEntry(OPEN, new Set(), [entry("mine", "user", 10), EXAMPLE])).toEqual({
    kind: "keep",
  });
});

test("opens another entry when the open one was removed", () => {
  const other = entry("other", "user", 5);
  expect(reconcileOpenEntry(OPEN, new Set(), [other, EXAMPLE])).toEqual({
    kind: "open-other",
    entry: other,
  });
});

test("falls back to an example when no user entry is left", () => {
  expect(reconcileOpenEntry(OPEN, new Set(), [EXAMPLE])).toEqual({
    kind: "open-other",
    entry: EXAMPLE,
  });
});

test("keeps a copy that has not been saved yet", () => {
  expect(reconcileOpenEntry({ ...OPEN, persisted: false }, new Set(), [EXAMPLE])).toEqual({
    kind: "keep",
  });
});

test("opens the stored version when it changed outside", () => {
  const replaced = entry("mine", "user", 99);
  expect(reconcileOpenEntry(OPEN, new Set(), [replaced, EXAMPLE])).toEqual({
    kind: "replace",
    entry: replaced,
  });
});

test("ignores a version this page wrote itself", () => {
  expect(reconcileOpenEntry(OPEN, new Set([99]), [entry("mine", "user", 99)])).toEqual({
    kind: "keep",
  });
});
