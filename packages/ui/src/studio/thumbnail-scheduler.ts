import type { Thumbnailer } from "../library";
import {
  contentFingerprint,
  type LibraryEntry,
  type LibraryStore,
  type WallpaperId,
} from "../library-store";

export const SETTLE_MS = 1500;
const IDLE_TIMEOUT_MS = 4000;
export const MAX_STORE_RETRIES = 3;

export type GeneratedThumbnail = {
  readonly id: WallpaperId;
  readonly fingerprint: string;
  readonly bytes: Uint8Array<ArrayBuffer>;
};

export type ThumbnailSchedulerOptions = {
  store: LibraryStore;
  createThumbnailer: () => Thumbnailer;
  whenIdle: (task: () => void) => () => void;
  isVisible: () => boolean;
  onGenerated: (generated: GeneratedThumbnail) => void;
  settleMs?: number;
};

export type ThumbnailScheduler = {
  scan: () => void;
  dispose: () => void;
};

export function whenBrowserIdle(task: () => void): () => void {
  if (typeof requestIdleCallback === "function") {
    const handle = requestIdleCallback(task, { timeout: IDLE_TIMEOUT_MS });
    return () => cancelIdleCallback(handle);
  }
  const handle = setTimeout(task, 0);
  return () => clearTimeout(handle);
}

function needsThumbnail(entry: LibraryEntry, failures: ReadonlyMap<WallpaperId, string>): boolean {
  if (entry.origin === "example" || entry.pkg.preview) return false;
  return failures.get(entry.id) !== contentFingerprint(entry.pkg);
}

type Pending = { entry: LibraryEntry; fingerprint: string };

export function createThumbnailScheduler({
  store,
  createThumbnailer,
  whenIdle,
  isVisible,
  onGenerated,
  settleMs = SETTLE_MS,
}: ThumbnailSchedulerOptions): ThumbnailScheduler {
  const failures = new Map<WallpaperId, string>();
  const storeErrors = new Map<WallpaperId, { fingerprint: string; count: number }>();
  let settleTimer: ReturnType<typeof setTimeout> | undefined;
  let cancelIdle: (() => void) | undefined;
  let running = false;
  let rescan = false;
  let disposed = false;
  let unsupported = false;
  let hiddenDuringRender = false;

  async function listPending(): Promise<Pending[]> {
    const listed = await store.list();
    if (!listed.ok) return [];
    return listed.value
      .filter((entry) => needsThumbnail(entry, failures))
      .map((entry) => ({ entry, fingerprint: contentFingerprint(entry.pkg) }));
  }

  async function generate(thumbnailer: Thumbnailer, { entry, fingerprint }: Pending) {
    hiddenDuringRender = !isVisible();
    const rendered = await thumbnailer.render(entry.pkg);
    if (disposed) return;
    if (!rendered.ok) {
      if (hiddenDuringRender || !isVisible()) return;
      failures.set(entry.id, fingerprint);
      if (rendered.error.kind === "webgl-unavailable") unsupported = true;
      return;
    }
    const stored = await store.setPreview(entry.id, fingerprint, rendered.value);
    if (stored.ok && stored.value)
      onGenerated({ id: entry.id, fingerprint, bytes: rendered.value });
    else if (!stored.ok) noteStoreError(entry.id, fingerprint);
  }

  function noteStoreError(id: WallpaperId, fingerprint: string) {
    const previous = storeErrors.get(id);
    const count = previous?.fingerprint === fingerprint ? previous.count + 1 : 1;
    storeErrors.set(id, { fingerprint, count });
    if (count >= MAX_STORE_RETRIES) failures.set(id, fingerprint);
  }

  async function drain() {
    running = true;
    let thumbnailer: Thumbnailer | undefined;
    try {
      for (const pending of await listPending()) {
        if (disposed || unsupported || !isVisible()) break;
        thumbnailer ??= createThumbnailer();
        await generate(thumbnailer, pending);
      }
    } finally {
      thumbnailer?.dispose();
      running = false;
    }
    if (rescan && !disposed) {
      rescan = false;
      scan();
    }
  }

  function scan() {
    if (!isVisible()) hiddenDuringRender = true;
    if (disposed || unsupported) return;
    if (running) {
      rescan = true;
      return;
    }
    clearTimeout(settleTimer);
    cancelIdle?.();
    settleTimer = setTimeout(() => {
      cancelIdle = whenIdle(() => {
        if (disposed || running) return;
        void drain();
      });
    }, settleMs);
  }

  return {
    scan,
    dispose() {
      disposed = true;
      clearTimeout(settleTimer);
      cancelIdle?.();
    },
  };
}
