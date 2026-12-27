import {
  GlyphRenderer,
  type GridLayout,
  type Result,
  WallpaperHost,
  type WallpaperPackage,
} from "@oleh-wallpapers/engine";

export const THUMBNAIL_WIDTH = 480;
export const THUMBNAIL_HEIGHT = 270;
export const THUMBNAIL_CAPTURE_SECONDS = 4;
export const THUMBNAIL_MAX_BYTES = 512 * 1024;

const QUALITIES = [0.8, 0.6, 0.4, 0.2];
const TIMEOUT_MARGIN_MS = 10_000;

export type ThumbnailError = {
  readonly kind: "webgl-unavailable" | "wallpaper-failed" | "timeout" | "encode-failed";
  readonly message: string;
};

export type ThumbnailBytes = Uint8Array<ArrayBuffer>;

export type Thumbnailer = {
  render(pkg: WallpaperPackage): Promise<Result<ThumbnailBytes, ThumbnailError>>;
  dispose(): void;
};

export type ThumbnailerOptions = { captureAfterSeconds?: number };

function failure(kind: ThumbnailError["kind"], message: string) {
  return { ok: false, error: { kind, message } } as const;
}

function encode(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/webp", quality));
}

async function encodeWithinLimit(
  canvas: HTMLCanvasElement,
): Promise<Result<ThumbnailBytes, ThumbnailError>> {
  let blob: Blob | null = null;
  for (const quality of QUALITIES) {
    blob = await encode(canvas, quality);
    if (blob?.type === "image/webp" && blob.size <= THUMBNAIL_MAX_BYTES) break;
  }
  if (blob?.type !== "image/webp") {
    return failure("encode-failed", "The browser cannot encode WebP images");
  }
  if (blob.size > THUMBNAIL_MAX_BYTES) {
    return failure("encode-failed", "The thumbnail is larger than 512 KB");
  }
  return { ok: true, value: new Uint8Array(await blob.arrayBuffer()) };
}

export function createThumbnailer(options: ThumbnailerOptions = {}): Thumbnailer {
  const captureAfterMs = (options.captureAfterSeconds ?? THUMBNAIL_CAPTURE_SECONDS) * 1000;
  let canvas: HTMLCanvasElement | null = null;
  let snapshot: HTMLCanvasElement | null = null;
  let renderer: GlyphRenderer | null = null;

  function claimRenderer(): GlyphRenderer | null {
    if (renderer) return renderer;
    try {
      canvas = document.createElement("canvas");
      snapshot = document.createElement("canvas");
      snapshot.width = THUMBNAIL_WIDTH;
      snapshot.height = THUMBNAIL_HEIGHT;
      renderer = new GlyphRenderer(canvas);
      return renderer;
    } catch {
      canvas = null;
      snapshot = null;
      return null;
    }
  }

  function render(pkg: WallpaperPackage): Promise<Result<ThumbnailBytes, ThumbnailError>> {
    const target = claimRenderer();
    if (!target || !canvas || !snapshot) {
      return Promise.resolve(failure("webgl-unavailable", "WebGL2 is not available"));
    }
    const surface = canvas;
    const frozen = snapshot;
    const { manifest, code, sprites } = pkg;
    const layout: GridLayout = target.resize({
      width: THUMBNAIL_WIDTH,
      height: THUMBNAIL_HEIGHT,
      devicePixelRatio: 1,
      render: manifest.render,
    });

    return new Promise((resolve) => {
      let host: WallpaperHost | null = null;
      let firstFrameAt: number | null = null;
      let settled = false;

      const settle = (result: Promise<Result<ThumbnailBytes, ThumbnailError>>) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        host?.dispose();
        void result.then(resolve, (cause: unknown) =>
          resolve({
            ok: false,
            error: {
              kind: "encode-failed",
              message: cause instanceof Error ? cause.message : String(cause),
            },
          }),
        );
      };
      const fail = (error: ThumbnailError) => settle(Promise.resolve({ ok: false, error }));
      const timer = setTimeout(
        () => fail({ kind: "timeout", message: "The wallpaper did not reach the capture time" }),
        captureAfterMs + TIMEOUT_MARGIN_MS,
      );

      host = new WallpaperHost({
        manifest,
        code,
        ...(sprites && { sprites }),
        shape: layout,
        overrides: {},
        onFrame: (buffers) => {
          if (settled) return;
          target.draw(buffers);
          const now = performance.now();
          firstFrameAt ??= now;
          if (now - firstFrameAt < captureAfterMs) return;
          frozen.getContext("2d")?.drawImage(surface, 0, 0);
          settle(encodeWithinLimit(frozen));
        },
        onError: () => {},
        onWarning: () => {},
        onStopped: (reason) =>
          fail({ kind: "wallpaper-failed", message: `The wallpaper stopped (${reason.kind})` }),
      });
      if (settled) host.dispose();
    });
  }

  return {
    render,
    dispose() {
      renderer?.dispose();
      renderer = null;
      canvas = null;
      snapshot = null;
    },
  };
}
