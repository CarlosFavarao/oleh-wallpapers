import { parseManifest, type WallpaperPackage } from "@oleh-wallpapers/engine";
import { afterEach, assert, expect, test, vi } from "vitest";
import type { ThumbnailError, Thumbnailer } from "../library";
import {
  contentFingerprint,
  createMemoryLibraryStore,
  type LibraryEntry,
  type LibraryStore,
  newWallpaperId,
} from "../library-store";
import {
  createThumbnailScheduler,
  type GeneratedThumbnail,
  MAX_STORE_RETRIES,
} from "./thumbnail-scheduler";

function entryOf(id: string, updatedAt: number, extra: Partial<WallpaperPackage> = {}) {
  const manifest = parseManifest({
    apiVersion: 1,
    id,
    name: id,
    version: "1.0.0",
    author: "test",
  });
  assert(manifest.ok, "expected a valid manifest");
  const entry: LibraryEntry = {
    id: newWallpaperId(),
    origin: "user",
    updatedAt,
    pkg: { manifest: manifest.value, code: `export const name = "${id}";`, ...extra },
  };
  return entry;
}

const BYTES = new Uint8Array([1, 2, 3]);

type Fake = {
  thumbnailer: Thumbnailer;
  rendered: string[];
  concurrent: { current: number; peak: number };
  disposed: { count: number };
  release: () => void;
};

function fakeThumbnailer(failWith?: ThumbnailError["kind"], gated = false): Fake {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const rendered: string[] = [];
  const concurrent = { current: 0, peak: 0 };
  const disposed = { count: 0 };
  const thumbnailer: Thumbnailer = {
    async render(pkg) {
      rendered.push(pkg.manifest.id);
      concurrent.current += 1;
      concurrent.peak = Math.max(concurrent.peak, concurrent.current);
      await (gated ? gate : new Promise((resolve) => setTimeout(resolve, 5)));
      concurrent.current -= 1;
      if (failWith) return { ok: false, error: { kind: failWith, message: failWith } };
      return { ok: true, value: new Uint8Array(BYTES) };
    },
    dispose: () => {
      disposed.count += 1;
    },
  };
  return { thumbnailer, rendered, concurrent, disposed, release };
}

const schedulers: { dispose: () => void }[] = [];

afterEach(() => {
  for (const scheduler of schedulers.splice(0)) scheduler.dispose();
});

function setup(
  entries: LibraryEntry[],
  fake: Fake,
  visible = () => true,
  wrapStore: (store: LibraryStore) => LibraryStore = (store) => store,
) {
  const store = wrapStore(createMemoryLibraryStore(entries));
  const generated: GeneratedThumbnail[] = [];
  const scheduler = createThumbnailScheduler({
    store,
    createThumbnailer: () => fake.thumbnailer,
    whenIdle: (task) => {
      const handle = setTimeout(task, 0);
      return () => clearTimeout(handle);
    },
    isVisible: visible,
    onGenerated: (item) => generated.push(item),
    settleMs: 0,
  });
  schedulers.push(scheduler);
  return { store, scheduler, generated };
}

async function settled() {
  await new Promise((resolve) => setTimeout(resolve, 80));
}

test("renders every entry without a preview, one at a time, and keeps updatedAt and order", async () => {
  const [older, newer, withPreview] = [
    entryOf("older", 10),
    entryOf("newer", 20),
    entryOf("authored", 30, { preview: new Uint8Array([9]) }),
  ];
  const fake = fakeThumbnailer();
  const { store, scheduler, generated } = setup([older, newer, withPreview], fake);

  scheduler.scan();
  await vi.waitFor(() => expect(generated).toHaveLength(2));

  expect(fake.rendered.sort()).toEqual(["newer", "older"]);
  expect(fake.concurrent.peak).toBe(1);
  expect(fake.disposed.count).toBe(1);
  const listed = await store.list();
  assert(listed.ok);
  expect(listed.value.map((entry) => [entry.id, entry.updatedAt])).toEqual([
    [withPreview.id, 30],
    [newer.id, 20],
    [older.id, 10],
  ]);
  expect(listed.value.every((entry) => entry.pkg.preview)).toBe(true);
  expect(Array.from(listed.value[0]?.pkg.preview ?? [])).toEqual([9]);
});

test("does not render again once every entry has a preview", async () => {
  const fake = fakeThumbnailer();
  const { scheduler, generated } = setup([entryOf("one", 1)], fake);

  scheduler.scan();
  await vi.waitFor(() => expect(generated).toHaveLength(1));
  scheduler.scan();
  scheduler.scan();
  await settled();

  expect(fake.rendered).toEqual(["one"]);
});

test("a wallpaper that failed is not retried until its content changes", async () => {
  const entry = entryOf("broken", 1);
  const fake = fakeThumbnailer("wallpaper-failed");
  const { store, scheduler } = setup([entry], fake);

  scheduler.scan();
  await vi.waitFor(() => expect(fake.rendered).toHaveLength(1));
  await settled();
  scheduler.scan();
  await settled();
  expect(fake.rendered).toHaveLength(1);

  await store.put({ ...entry, pkg: { ...entry.pkg, code: "export const changed = 1;" } });
  scheduler.scan();
  await vi.waitFor(() => expect(fake.rendered).toHaveLength(2));
});

test("a thumbnail rendered for code that was edited meanwhile is dropped, then rendered again", async () => {
  const entry = entryOf("edited", 1);
  const fake = fakeThumbnailer(undefined, true);
  const { store, scheduler, generated } = setup([entry], fake);

  scheduler.scan();
  await vi.waitFor(() => expect(fake.rendered).toHaveLength(1));
  const edited = { ...entry, updatedAt: 2, pkg: { ...entry.pkg, code: "export const next = 2;" } };
  await store.put(edited);
  fake.release();
  await vi.waitFor(() => expect(fake.disposed.count).toBe(1));
  expect(generated).toHaveLength(0);
  expect((await store.get(entry.id)) as unknown).toMatchObject({
    ok: true,
    value: { updatedAt: 2 },
  });

  scheduler.scan();
  await vi.waitFor(() => expect(generated).toHaveLength(1));
  expect(generated[0]?.fingerprint).toBe(contentFingerprint(edited.pkg));
});

test("stops for good when WebGL is unavailable", async () => {
  const fake = fakeThumbnailer("webgl-unavailable");
  const { scheduler } = setup([entryOf("alpha", 1), entryOf("bravo", 2)], fake);

  scheduler.scan();
  await vi.waitFor(() => expect(fake.rendered).toHaveLength(1));
  await settled();
  scheduler.scan();
  await settled();

  expect(fake.rendered).toHaveLength(1);
});

test("waits while the page is hidden", async () => {
  const fake = fakeThumbnailer();
  let visible = false;
  const { scheduler, generated } = setup([entryOf("alpha", 1)], fake, () => visible);

  scheduler.scan();
  await settled();
  expect(fake.rendered).toHaveLength(0);

  visible = true;
  scheduler.scan();
  await vi.waitFor(() => expect(generated).toHaveLength(1));
});

test("a render that ran while the page was hidden is not recorded as a failure", async () => {
  const fake = fakeThumbnailer("timeout", true);
  let visible = true;
  const { scheduler, generated } = setup([entryOf("alpha", 1)], fake, () => visible);

  scheduler.scan();
  await vi.waitFor(() => expect(fake.rendered).toHaveLength(1));
  visible = false;
  scheduler.scan();
  fake.release();
  await vi.waitFor(() => expect(fake.disposed.count).toBe(1));
  visible = true;
  scheduler.scan();
  await vi.waitFor(() => expect(fake.rendered).toHaveLength(2));
  expect(generated).toHaveLength(0);
});

test("a store error is retried on the next scan, up to a limit", async () => {
  const fake = fakeThumbnailer();
  let calls = 0;
  const failing = (store: LibraryStore): LibraryStore => ({
    ...store,
    setPreview: async (...args) => {
      calls += 1;
      if (calls <= 2) return { ok: false, error: { kind: "unavailable", message: "busy" } };
      return store.setPreview(...args);
    },
  });
  const { scheduler, generated } = setup([entryOf("alpha", 1)], fake, () => true, failing);

  for (let attempt = 0; attempt < 2; attempt += 1) {
    scheduler.scan();
    await vi.waitFor(() => expect(calls).toBe(attempt + 1));
    await settled();
  }
  scheduler.scan();
  await vi.waitFor(() => expect(generated).toHaveLength(1));
  expect(fake.rendered).toHaveLength(3);
});

test("gives up on a wallpaper whose store write keeps failing", async () => {
  const fake = fakeThumbnailer();
  const alwaysFailing = (store: LibraryStore): LibraryStore => ({
    ...store,
    setPreview: async () => ({ ok: false, error: { kind: "unavailable", message: "busy" } }),
  });
  const { scheduler } = setup([entryOf("alpha", 1)], fake, () => true, alwaysFailing);

  for (let attempt = 0; attempt < 6; attempt += 1) {
    scheduler.scan();
    await settled();
  }

  expect(fake.rendered).toHaveLength(MAX_STORE_RETRIES);
});

test("never renders the bundled examples", async () => {
  const fake = fakeThumbnailer();
  const example: LibraryEntry = { ...entryOf("plasma", 1), origin: "example" };
  const { scheduler } = setup([example, entryOf("mine", 2)], fake);

  scheduler.scan();
  await vi.waitFor(() => expect(fake.rendered).toEqual(["mine"]));
  await settled();

  expect(fake.rendered).toEqual(["mine"]);
});
