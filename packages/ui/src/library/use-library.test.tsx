import {
  compileGraph,
  type Graph,
  type Manifest,
  parseGraph,
  parseManifest,
  parseSprite,
  readPackage,
  writePackage,
} from "@oleh-wallpapers/engine";
import nodesGraphJson from "@oleh-wallpapers/wallpapers/templates/nodes/graph.json";
import nodesManifestJson from "@oleh-wallpapers/wallpapers/templates/nodes/manifest.json";
import { act, renderHook } from "@testing-library/react";
import { afterEach, assert, beforeEach, expect, test, vi } from "vitest";
import {
  createMemoryLibraryStore,
  type LibraryEntry,
  type LibraryStore,
  newWallpaperId,
} from "../library-store";
import type { PreviewDecoder } from "./decode-preview";
import { stubObjectUrls } from "./test-support";
import { UNDO_WINDOW_MS, useLibrary } from "./use-library";

function manifestOf(id: string, name: string): Manifest {
  const parsed = parseManifest({ apiVersion: 1, id, name, version: "1.2.0", author: "Me" });
  assert(parsed.ok, "expected a valid manifest");
  return parsed.value;
}

function entryOf(
  id: string,
  name: string,
  origin: LibraryEntry["origin"] = "user",
  updatedAt = 1,
): LibraryEntry {
  return {
    id: newWallpaperId(),
    origin,
    updatedAt,
    pkg: { manifest: manifestOf(id, name), code: "export default {};" },
  };
}

function oleh(id: string, name: string, fileName = "pack.oleh"): File {
  const written = writePackage({ manifest: manifestOf(id, name), code: "export default {};" });
  assert(written.ok, "expected the package to be written");
  return new File([written.value], fileName);
}

async function setup(
  entries: LibraryEntry[],
  onChange: () => void = () => {},
  onImported?: (entry: LibraryEntry) => void,
) {
  const store = createMemoryLibraryStore(entries);
  const hook = renderHook(({ revision }) => useLibrary(store, revision, onChange, { onImported }), {
    initialProps: { revision: 0 },
  });
  await act(async () => {});
  return { store, ...hook };
}

async function storedIds(store: LibraryStore): Promise<string[]> {
  const listed = await store.list();
  assert(listed.ok, "expected list to succeed");
  return listed.value.map((entry) => entry.pkg.manifest.id).sort();
}

let urls: ReturnType<typeof stubObjectUrls>;

beforeEach(() => {
  urls = stubObjectUrls();
});

afterEach(() => {
  urls.restore();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("loads entries and reloads when the revision changes", async () => {
  const { store, result, rerender } = await setup([entryOf("rain", "Rain")]);
  expect(result.current.entries).toHaveLength(1);

  await store.put(entryOf("plasma", "Plasma", "user", 2));
  expect(result.current.entries).toHaveLength(1);

  rerender({ revision: 1 });
  await act(async () => {});
  expect(result.current.entries).toHaveLength(2);
});

test("imports a valid package as a new user entry", async () => {
  const { store, result } = await setup([]);
  await act(() => result.current.importFile(oleh("rain", "Rain")));
  expect(result.current.entries).toHaveLength(1);
  expect(result.current.entries[0]?.origin).toBe("user");
  expect(await storedIds(store)).toEqual(["rain"]);
});

test("an import reports the saved entry and drops the pending undo", async () => {
  const onImported = vi.fn();
  const rain = entryOf("rain", "Rain");
  const { result } = await setup([rain], () => {}, onImported);
  await act(() => result.current.remove(rain));
  expect(result.current.removed?.id).toBe(rain.id);

  await act(() => result.current.importFile(oleh("plasma", "Plasma")));
  expect(result.current.removed).toBeNull();
  expect(onImported).toHaveBeenCalledOnce();
  expect(onImported.mock.calls[0]?.[0].pkg.manifest.id).toBe("plasma");
});

test("a failed import leaves the pending undo and reports nothing", async () => {
  const onImported = vi.fn();
  const rain = entryOf("rain", "Rain");
  const { result } = await setup([rain], () => {}, onImported);
  await act(() => result.current.remove(rain));

  await act(() => result.current.importFile(new File([new Uint8Array([1, 2, 3])], "broken.oleh")));
  expect(result.current.removed?.id).toBe(rain.id);
  expect(onImported).not.toHaveBeenCalled();
});

test("duplicating does not report an import", async () => {
  const onImported = vi.fn();
  const rain = entryOf("rain", "Rain");
  const { result } = await setup([rain], () => {}, onImported);
  await act(() => result.current.duplicate(rain));
  expect(onImported).not.toHaveBeenCalled();
});

async function importedAfterUndoRemoval(
  entries: LibraryEntry[],
  removeIndex: number,
  file: File,
  choice?: "replace" | "keep" | "cancel",
) {
  const onImported = vi.fn();
  const { result, store } = await setup(entries, () => {}, onImported);
  const doomed = result.current.entries[removeIndex];
  assert(doomed);
  await act(() => result.current.remove(doomed));
  expect(result.current.removed?.id).toBe(doomed.id);
  await act(() => result.current.importFile(file));
  if (choice) await act(() => result.current.resolveCollision(choice));
  return { onImported, result, store, doomed };
}

test("replace reports the replaced entry and drops the pending undo", async () => {
  const existing = entryOf("rain", "Rain");
  const other = entryOf("plasma", "Plasma");
  const { onImported, result } = await importedAfterUndoRemoval(
    [existing, other],
    1,
    oleh("rain", "Rain v2"),
    "replace",
  );
  expect(result.current.removed).toBeNull();
  expect(onImported).toHaveBeenCalledOnce();
  const reported = onImported.mock.calls[0]?.[0];
  expect(reported.id).toBe(existing.id);
  expect(reported.pkg.manifest.name).toBe("Rain v2");
});

test("keep both reports the new entry and drops the pending undo", async () => {
  const existing = entryOf("rain", "Rain");
  const other = entryOf("plasma", "Plasma");
  const { onImported, result } = await importedAfterUndoRemoval(
    [existing, other],
    1,
    oleh("rain", "Rain"),
    "keep",
  );
  expect(result.current.removed).toBeNull();
  expect(onImported).toHaveBeenCalledOnce();
  const reported = onImported.mock.calls[0]?.[0];
  expect(reported.id).not.toBe(existing.id);
  expect(reported.pkg.manifest.id).toBe("rain-2");
});

test("an import renamed over a bundled example reports it and drops the pending undo", async () => {
  const example = entryOf("rain", "Rain", "example");
  const mine = entryOf("plasma", "Plasma");
  const { onImported, result } = await importedAfterUndoRemoval(
    [example, mine],
    1,
    oleh("rain", "Rain"),
  );
  expect(result.current.removed).toBeNull();
  expect(onImported).toHaveBeenCalledOnce();
  expect(onImported.mock.calls[0]?.[0].pkg.manifest.id).toBe("rain-2");
});

test("cancelling a collision reports nothing and keeps the pending undo", async () => {
  const existing = entryOf("rain", "Rain");
  const other = entryOf("plasma", "Plasma");
  const { onImported, result, doomed } = await importedAfterUndoRemoval(
    [existing, other],
    1,
    oleh("rain", "Rain v2"),
    "cancel",
  );
  expect(onImported).not.toHaveBeenCalled();
  expect(result.current.removed?.id).toBe(doomed.id);
});

test("an invalid file reports each error with the file name", async () => {
  const { result } = await setup([]);
  await act(() => result.current.importFile(new File([new Uint8Array([1, 2, 3])], "broken.oleh")));
  expect(result.current.entries).toHaveLength(0);
  expect(result.current.notices.length).toBeGreaterThan(0);
  expect(result.current.notices[0]?.title).toContain("broken.oleh");
});

test("keep both gives the import a free id and name", async () => {
  const { store, result } = await setup([entryOf("rain", "Rain")]);
  await act(() => result.current.importFile(oleh("rain", "Rain")));
  expect(result.current.collision?.existing.pkg.manifest.id).toBe("rain");
  await act(() => result.current.resolveCollision("keep"));
  expect(await storedIds(store)).toEqual(["rain", "rain-2"]);
  const names = result.current.entries.map((entry) => entry.pkg.manifest.name).sort();
  expect(names).toEqual(["Rain", "Rain (2)"]);
});

test("replace overwrites the existing user entry", async () => {
  const existing = entryOf("rain", "Rain");
  const { store, result } = await setup([existing]);
  await act(() => result.current.importFile(oleh("rain", "Rain v2")));
  await act(() => result.current.resolveCollision("replace"));
  const stored = await store.get(existing.id);
  assert(stored.ok);
  expect(stored.value?.pkg.manifest.name).toBe("Rain v2");
  expect(result.current.entries).toHaveLength(1);
});

test("cancel leaves the library untouched", async () => {
  const { store, result } = await setup([entryOf("rain", "Rain")]);
  await act(() => result.current.importFile(oleh("rain", "Rain v2")));
  await act(() => result.current.resolveCollision("cancel"));
  expect(result.current.collision).toBeNull();
  expect(await storedIds(store)).toEqual(["rain"]);
});

test("an id that matches only an example is kept both without asking", async () => {
  const { store, result } = await setup([entryOf("rain", "Rain", "example")]);
  await act(() => result.current.importFile(oleh("rain", "Rain")));
  expect(result.current.collision).toBeNull();
  expect(await storedIds(store)).toEqual(["rain", "rain-2"]);
  const imported = result.current.entries.find((entry) => entry.pkg.manifest.id === "rain-2");
  expect(imported?.origin).toBe("user");
});

test("export downloads <id>-<version>.oleh and revokes the object URL", async () => {
  vi.useFakeTimers();
  const download: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    download.push(this.download);
  });
  const { result } = await setup([entryOf("rain", "Rain")]);
  const entry = result.current.entries[0];
  assert(entry);
  await act(() => result.current.exportEntry(entry));
  expect(download).toEqual(["rain-1.2.0.oleh"]);
  expect(urls.create).toHaveBeenCalledTimes(1);
  await act(async () => {
    await vi.runAllTimersAsync();
  });
  expect(urls.revoke).toHaveBeenCalledWith("blob:test");
});

test("export of a package over the limits reports the error", async () => {
  const oversized: LibraryEntry = {
    ...entryOf("rain", "Rain"),
    pkg: { manifest: manifestOf("rain", "Rain"), code: "x".repeat(1024 * 1024 + 1) },
  };
  const { result } = await setup([oversized]);
  const entry = result.current.entries[0];
  assert(entry);
  await act(() => result.current.exportEntry(entry));
  expect(result.current.notices[0]?.message).toContain("main.js");
});

test("duplicating twice yields distinct free ids", async () => {
  const { store, result } = await setup([entryOf("rain", "Rain")]);
  const original = result.current.entries[0];
  assert(original);
  await act(() => result.current.duplicate(original));
  const copy = result.current.entries.find((entry) => entry.pkg.manifest.id === "rain-2");
  assert(copy);
  expect(copy.pkg.manifest.name).toBe("Rain (copy)");
  await act(() => result.current.duplicate(copy));
  const ids = await storedIds(store);
  expect(new Set(ids).size).toBe(3);
});

test("remove deletes at once, undo restores, and the bar expires after six seconds", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const { store, result } = await setup([entryOf("rain", "Rain"), entryOf("plasma", "Plasma")]);
  const rain = result.current.entries.find((entry) => entry.pkg.manifest.id === "rain");
  assert(rain);

  await act(() => result.current.remove(rain));
  expect(result.current.entries).toHaveLength(1);
  expect(result.current.removed?.id).toBe(rain.id);

  await act(() => result.current.undoRemove());
  expect(await storedIds(store)).toEqual(["plasma", "rain"]);
  expect(result.current.removed).toBeNull();

  await act(() => result.current.remove(rain));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS);
  });
  expect(result.current.removed).toBeNull();
  expect(await storedIds(store)).toEqual(["plasma"]);
});

test("examples cannot be removed", async () => {
  const { store, result } = await setup([entryOf("rain", "Rain", "example")]);
  const example = result.current.entries[0];
  assert(example);
  await act(() => result.current.remove(example));
  expect(await storedIds(store)).toEqual(["rain"]);
  expect(result.current.removed).toBeNull();
});

test("a store that is unavailable shows what to do and keeps the hook working", async () => {
  const store: LibraryStore = {
    list: async () => ({
      ok: false,
      error: { kind: "unavailable", message: "Storage is blocked." },
    }),
    get: async () => ({ ok: true, value: undefined }),
    put: async () => ({ ok: true, value: undefined }),
    remove: async () => ({ ok: true, value: undefined }),
    setPreview: async () => ({ ok: true, value: false }),
  };
  const { result } = renderHook(() => useLibrary(store, 0, () => {}));
  await act(async () => {});
  expect(result.current.entries).toEqual([]);
  expect(result.current.notices[0]?.message).toContain("Storage is blocked.");
  expect(result.current.notices[0]?.message).toContain("reload");
});

test("a quota error on import is reported", async () => {
  const base = createMemoryLibraryStore([]);
  const store: LibraryStore = {
    ...base,
    put: async () => ({ ok: false, error: { kind: "quota", message: "No room left." } }),
  };
  const { result } = renderHook(() => useLibrary(store, 0, () => {}));
  await act(async () => {});
  await act(() => result.current.importFile(oleh("rain", "Rain")));
  expect(result.current.notices[0]?.title).toBe("Library is full");
});

test("onChange fires after each successful put or remove", async () => {
  const onChange = vi.fn();
  const { result } = await setup([entryOf("rain", "Rain")], onChange);
  const rain = result.current.entries[0];
  assert(rain);

  await act(() => result.current.importFile(oleh("plasma", "Plasma")));
  expect(onChange).toHaveBeenCalledTimes(1);
  await act(() => result.current.duplicate(rain));
  expect(onChange).toHaveBeenCalledTimes(2);
  await act(() => result.current.importFile(oleh("rain", "Rain")));
  await act(() => result.current.resolveCollision("keep"));
  expect(onChange).toHaveBeenCalledTimes(3);
  await act(() => result.current.importFile(oleh("rain", "Rain")));
  await act(() => result.current.resolveCollision("replace"));
  expect(onChange).toHaveBeenCalledTimes(4);
  await act(() => result.current.remove(rain));
  expect(onChange).toHaveBeenCalledTimes(5);
  await act(() => result.current.undoRemove());
  expect(onChange).toHaveBeenCalledTimes(6);
});

test("onChange does not fire when the store rejects the write", async () => {
  const onChange = vi.fn();
  const base = createMemoryLibraryStore([]);
  const store: LibraryStore = {
    ...base,
    put: async () => ({ ok: false, error: { kind: "quota", message: "No room left." } }),
  };
  const { result } = renderHook(() => useLibrary(store, 0, onChange));
  await act(async () => {});
  await act(() => result.current.importFile(oleh("rain", "Rain")));
  expect(onChange).not.toHaveBeenCalled();
});

test("undo gives the entry a free id when another one took its id meanwhile", async () => {
  const { store, result } = await setup([entryOf("rain", "Rain")]);
  const rain = result.current.entries[0];
  assert(rain);
  await act(() => result.current.remove(rain));
  await store.put(entryOf("rain", "Rain", "user", 2));
  await act(() => result.current.undoRemove());
  expect(await storedIds(store)).toEqual(["rain", "rain-2"]);
  expect(result.current.entries.map((entry) => entry.pkg.manifest.name).sort()).toEqual([
    "Rain",
    "Rain (2)",
  ]);
});

test("concurrent duplicates run one after the other and get distinct ids", async () => {
  const base = createMemoryLibraryStore([entryOf("rain", "Rain")]);
  const slow = <T,>(value: Promise<T>) =>
    new Promise<T>((resolve) => setTimeout(() => resolve(value), 15));
  const store: LibraryStore = {
    list: () => slow(base.list()),
    get: (id) => slow(base.get(id)),
    put: (entry) => slow(base.put(entry)),
    remove: (id) => slow(base.remove(id)),
    setPreview: (id, fingerprint, preview) => slow(base.setPreview(id, fingerprint, preview)),
  };
  const { result } = renderHook(() => useLibrary(store, 0, () => {}));
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 40));
  });
  const rain = result.current.entries[0];
  assert(rain);
  await act(async () => {
    await Promise.all([result.current.duplicate(rain), result.current.duplicate(rain)]);
  });
  expect(await storedIds(base)).toEqual(["rain", "rain-2", "rain-3"]);
});

test("a file over the package limit is refused before it is read", async () => {
  const { result } = await setup([]);
  const big = new File([new Uint8Array(1)], "big.oleh");
  Object.defineProperty(big, "size", { value: 5 * 1024 * 1024 + 1 });
  const read = vi.spyOn(big, "arrayBuffer");
  await act(() => result.current.importFile(big));
  expect(read).not.toHaveBeenCalled();
  expect(result.current.notices[0]?.message).toContain("5 MB");
});

test("a file that cannot be read becomes an error on screen", async () => {
  const { result } = await setup([]);
  const file = new File([new Uint8Array(1)], "locked.oleh");
  vi.spyOn(file, "arrayBuffer").mockRejectedValue(new Error("Permission denied"));
  await act(() => result.current.importFile(file));
  expect(result.current.notices[0]?.title).toContain("locked.oleh");
  expect(result.current.notices[0]?.message).toContain("Permission denied");
});

test("a second import while a collision is pending leaves the first one alone", async () => {
  const { store, result } = await setup([entryOf("rain", "Rain"), entryOf("plasma", "Plasma")]);
  await act(() => result.current.importFile(oleh("rain", "Rain v2")));
  await act(() => result.current.importFile(oleh("plasma", "Plasma v2")));
  expect(result.current.collision?.pkg.manifest.name).toBe("Rain v2");
  await act(() => result.current.resolveCollision("replace"));
  expect(result.current.collision).toBeNull();
  const names = result.current.entries.map((entry) => entry.pkg.manifest.name).sort();
  expect(names).toEqual(["Plasma", "Rain v2"]);
  expect(await storedIds(store)).toEqual(["plasma", "rain"]);
});

function nodesPackage(): { manifest: Manifest; graph: Graph } {
  const manifest = parseManifest(nodesManifestJson);
  const graph = parseGraph(nodesGraphJson);
  assert(manifest.ok && graph.ok, "expected the nodes template to be valid");
  return { manifest: manifest.value, graph: graph.value };
}

function ohFile(pkg: Parameters<typeof writePackage>[0]): File {
  const written = writePackage(pkg);
  assert(written.ok, "expected the package to be written");
  return new File([written.value], "nodes.oleh");
}

test("importing a graph package replaces the code with the compiled graph", async () => {
  const { manifest, graph } = nodesPackage();
  const compiled = compileGraph(graph, manifest);
  assert(compiled.ok, "expected the graph to compile");
  const { result } = await setup([]);
  await act(() => result.current.importFile(ohFile({ manifest, graph, code: "stale" })));
  expect(result.current.entries[0]?.pkg.code).toBe(compiled.value);
  expect(result.current.entries[0]?.pkg.graph).toEqual(graph);
});

test("importing a scene graph compiles it against the sprites of the package", async () => {
  const manifest = manifestOf("pond", "Pond");
  const parsedGraph = parseGraph({
    graphVersion: 2,
    nodes: [
      { id: "fish", type: "spriteLayer", position: { x: 0, y: 0 }, values: { sprite: "fish" } },
      { id: "out", type: "scene", position: { x: 200, y: 0 } },
    ],
    edges: [{ from: { node: "fish", port: "layer" }, to: { node: "out", port: "layer1" } }],
  });
  const sprite = parseSprite("fish", {
    spriteVersion: 1,
    width: 3,
    height: 1,
    chars: ["><>"],
    fg: ["ff8800ff8800ff8800"],
  });
  assert(parsedGraph.ok && sprite.ok, "expected a valid scene and sprite");
  const compiled = compileGraph(parsedGraph.value, manifest, ["fish"]);
  assert(compiled.ok, "expected the scene to compile");
  const { result } = await setup([]);
  await act(() =>
    result.current.importFile(
      ohFile({ manifest, graph: parsedGraph.value, code: "stale", sprites: [sprite.value] }),
    ),
  );
  expect(result.current.entries[0]?.pkg.code).toBe(compiled.value);
});

test("importing a graph that does not compile keeps the package as it came", async () => {
  const { manifest, graph } = nodesPackage();
  const withoutParams = { ...manifest, params: {} };
  const { result } = await setup([]);
  await act(() =>
    result.current.importFile(ohFile({ manifest: withoutParams, graph, code: "stale" })),
  );
  expect(result.current.entries[0]?.pkg.code).toBe("stale");
  expect(result.current.entries[0]?.pkg.graph).toEqual(graph);
});

async function exportedPackage(entry: LibraryEntry, decode: PreviewDecoder) {
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  const store = createMemoryLibraryStore([entry]);
  const { result } = renderHook(() =>
    useLibrary(store, 0, () => {}, { thumbnailUrlFor: () => "/assets/preview.webp", decode }),
  );
  await act(async () => {});
  const listed = result.current.entries[0];
  assert(listed);
  await act(() => result.current.exportEntry(listed));
  const [blob] = urls.create.mock.calls[0] as unknown as [Blob];
  const bytes = await new Promise<Uint8Array>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.readAsArrayBuffer(blob);
  });
  const read = readPackage(bytes);
  assert(read.ok, "expected the export to read back");
  return read.value;
}

test("exporting an example without bytes carries the decoded preview of its url", async () => {
  const decode = vi.fn(async () => new Uint8Array([9, 8, 7]));

  const exported = await exportedPackage(entryOf("rain", "Rain", "example"), decode);

  expect(decode).toHaveBeenCalledWith("/assets/preview.webp");
  expect(Array.from(exported.preview ?? [])).toEqual([9, 8, 7]);
});

test("exporting an example whose image cannot be decoded leaves the preview out", async () => {
  const exported = await exportedPackage(entryOf("rain", "Rain", "example"), async () => undefined);

  expect(exported.preview).toBeUndefined();
});

test("preview bytes win over the url on export", async () => {
  const decode = vi.fn(async () => new Uint8Array([9]));
  const plain = entryOf("rain", "Rain", "example");
  const withBytes = { ...plain, pkg: { ...plain.pkg, preview: new Uint8Array([1, 2]) } };

  const exported = await exportedPackage(withBytes, decode);

  expect(decode).not.toHaveBeenCalled();
  expect(Array.from(exported.preview ?? [])).toEqual([1, 2]);
});
