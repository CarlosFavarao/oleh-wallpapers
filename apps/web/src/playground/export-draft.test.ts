import {
  type Graph,
  parseGraph,
  parseManifest,
  parseSprite,
  readPackage,
} from "@oleh-wallpapers/engine";
import { contentFingerprint, type LibraryEntry, newWallpaperId } from "@oleh-wallpapers/ui";
import nodesGraphJson from "@oleh-wallpapers/wallpapers/templates/nodes/graph.json";
import nodesManifestJson from "@oleh-wallpapers/wallpapers/templates/nodes/manifest.json";
import { assert, expect, test, vi } from "vitest";
import { initialState, playgroundReducer } from "./draft";
import { exportDraft } from "./export-draft";

const downloads = vi.hoisted(() => ({ bytes: [] as Uint8Array[] }));

vi.mock("@oleh-wallpapers/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@oleh-wallpapers/ui")>()),
  downloadBytes: (bytes: Uint8Array) => downloads.bytes.push(bytes),
}));

test("exports the edited graph, not the one the wallpaper was opened with", async () => {
  const manifest = parseManifest(nodesManifestJson);
  const opened = parseGraph(nodesGraphJson);
  assert(manifest.ok && opened.ok);
  const entry: LibraryEntry = {
    id: newWallpaperId(),
    origin: "user",
    updatedAt: 1,
    pkg: { manifest: manifest.value, code: "", graph: opened.value },
  };
  const edited: Graph = {
    ...opened.value,
    nodes: opened.value.nodes.map((node) =>
      node.id === "level" ? { ...node, values: { ...node.values, inMin: -3 } } : node,
    ),
  };
  const state = playgroundReducer(initialState(entry), {
    type: "edit-graph",
    graph: edited,
    fork: { id: newWallpaperId(), takenIds: new Set(), now: 2 },
  });

  expect(await exportDraft(state.draft)).toBeNull();

  const written = downloads.bytes[0];
  assert(written);
  const read = readPackage(written);
  assert(read.ok);
  expect(read.value.graph).toEqual(edited);
  expect(read.value.code).toBe(state.draft.code);
});

test("exports the sprites of the draft and reads them back", async () => {
  const manifest = parseManifest(nodesManifestJson);
  const sprite = parseSprite("hero", {
    spriteVersion: 1,
    width: 2,
    height: 1,
    chars: ["▀#"],
    fg: ["ff8800------"],
    bg: ["0000ff------"],
  });
  assert(manifest.ok && sprite.ok);
  const entry: LibraryEntry = {
    id: newWallpaperId(),
    origin: "user",
    updatedAt: 1,
    pkg: { manifest: manifest.value, code: "export function main() {}" },
  };
  const state = playgroundReducer(initialState(entry), {
    type: "edit-sprites",
    sprites: [sprite.value],
    fork: { id: newWallpaperId(), takenIds: new Set(), now: 2 },
  });
  downloads.bytes.length = 0;

  expect(await exportDraft(state.draft)).toBeNull();

  const written = downloads.bytes[0];
  assert(written);
  const read = readPackage(written);
  assert(read.ok);
  expect(read.value.sprites).toEqual([sprite.value]);
});

test("exports the thumbnail generated after the wallpaper was opened", async () => {
  const manifest = parseManifest(nodesManifestJson);
  assert(manifest.ok);
  const entry: LibraryEntry = {
    id: newWallpaperId(),
    origin: "user",
    updatedAt: 1,
    pkg: { manifest: manifest.value, code: "export function main() {}" },
  };
  const opened = initialState(entry);
  const bytes = new Uint8Array([9, 8, 7]);
  const generated = playgroundReducer(opened, {
    type: "preview-generated",
    id: entry.id,
    fingerprint: contentFingerprint(entry.pkg),
    bytes,
  });
  downloads.bytes.length = 0;

  expect(await exportDraft(generated.draft)).toBeNull();

  const read = readPackage(downloads.bytes[0] ?? new Uint8Array());
  assert(read.ok);
  expect(Array.from(read.value.preview ?? [])).toEqual([9, 8, 7]);
});

test("exports an untouched example with its decoded preview.webp", async () => {
  const manifest = parseManifest(nodesManifestJson);
  assert(manifest.ok);
  const entry: LibraryEntry = {
    id: newWallpaperId(),
    origin: "example",
    updatedAt: 1,
    pkg: { manifest: manifest.value, code: "export function main() {}" },
  };
  const { draft } = initialState(entry);
  const decoded = new Uint8Array([3, 2, 1]);
  const requested: string[] = [];
  downloads.bytes.length = 0;

  const failure = await exportDraft(draft, {
    thumbnailUrlFor: () => "/assets/preview-x.webp",
    decode: async (url) => {
      requested.push(url);
      return decoded;
    },
  });

  expect(failure).toBeNull();
  expect(requested).toEqual(["/assets/preview-x.webp"]);
  const read = readPackage(downloads.bytes[0] ?? new Uint8Array());
  assert(read.ok);
  expect(Array.from(read.value.preview ?? [])).toEqual([3, 2, 1]);
});

test("exports without a preview when the example image cannot be decoded", async () => {
  const manifest = parseManifest(nodesManifestJson);
  assert(manifest.ok);
  const entry: LibraryEntry = {
    id: newWallpaperId(),
    origin: "example",
    updatedAt: 1,
    pkg: { manifest: manifest.value, code: "export function main() {}" },
  };
  downloads.bytes.length = 0;

  const failure = await exportDraft(initialState(entry).draft, {
    thumbnailUrlFor: () => "/assets/preview-x.webp",
    decode: async () => undefined,
  });

  expect(failure).toBeNull();
  const read = readPackage(downloads.bytes[0] ?? new Uint8Array());
  assert(read.ok);
  expect(read.value.preview).toBeUndefined();
});
