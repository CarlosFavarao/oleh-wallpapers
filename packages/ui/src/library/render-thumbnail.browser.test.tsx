import { parseManifest, type WallpaperPackage } from "@oleh-wallpapers/engine";
import { assert, expect, test, vi } from "vitest";
import {
  createThumbnailer,
  THUMBNAIL_HEIGHT,
  THUMBNAIL_MAX_BYTES,
  THUMBNAIL_WIDTH,
} from "./render-thumbnail";

const CAPTURE_SECONDS = 0.3;

function packageOf(code: string, render: Record<string, unknown> = {}): WallpaperPackage {
  const manifest = parseManifest({
    apiVersion: 1,
    id: "thumb-test",
    name: "Thumb test",
    version: "1.0.0",
    author: "test",
    render,
  });
  assert(manifest.ok, "expected a valid manifest");
  return { manifest: manifest.value, code };
}

const SOLID_RED = `export function main() {
  return { char: "@", fg: "#ffffff", bg: "#ff0000" };
}`;

const STRIPES = `export function main(cell) {
  return { char: "#", fg: "#00ff00", bg: cell.x % 2 === 0 ? "#0000ff" : "#000000" };
}`;

const BROKEN = `export function main() { return 1 +; }`;

async function decode(bytes: Uint8Array<ArrayBuffer>) {
  const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/webp" }));
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext("2d");
  assert(context, "expected a 2d context");
  context.drawImage(bitmap, 0, 0);
  return { width: bitmap.width, height: bitmap.height, pixels: context.getImageData(0, 0, 4, 4) };
}

function riffHeader(bytes: Uint8Array) {
  const text = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
  return { riff: text(0, 4), webp: text(8, 12) };
}

test("a wallpaper frame becomes a 16:9 WebP within the size limit", async () => {
  const thumbnailer = createThumbnailer({ captureAfterSeconds: CAPTURE_SECONDS });
  const result = await thumbnailer.render(packageOf(SOLID_RED));
  thumbnailer.dispose();
  assert(result.ok, "expected the thumbnail to render");
  expect(riffHeader(result.value)).toEqual({ riff: "RIFF", webp: "WEBP" });
  expect(result.value.byteLength).toBeLessThanOrEqual(THUMBNAIL_MAX_BYTES);
  const image = await decode(result.value);
  expect([image.width, image.height]).toEqual([THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT]);
  const [red = 0, green = 255, blue = 255] = image.pixels.data;
  expect(red).toBeGreaterThan(150);
  expect(green).toBeLessThan(120);
  expect(blue).toBeLessThan(120);
});

test("one renderer draws different wallpapers one after the other", async () => {
  const thumbnailer = createThumbnailer({ captureAfterSeconds: CAPTURE_SECONDS });
  const first = await thumbnailer.render(packageOf(STRIPES, { fontSize: 12 }));
  const second = await thumbnailer.render(packageOf(SOLID_RED, { fontSize: 28 }));
  thumbnailer.dispose();
  assert(first.ok && second.ok, "expected both thumbnails to render");
  expect(first.value).not.toEqual(second.value);
  const [red = 0] = (await decode(second.value)).pixels.data;
  expect(red).toBeGreaterThan(150);
});

test("a wallpaper that fails to load gives an error and not an image", async () => {
  const thumbnailer = createThumbnailer({ captureAfterSeconds: CAPTURE_SECONDS });
  const result = await thumbnailer.render(packageOf(BROKEN));
  thumbnailer.dispose();
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error.kind).toBe("wallpaper-failed");
});

test("an encoder that throws gives an encode-failed error and the next render still works", async () => {
  const thumbnailer = createThumbnailer({ captureAfterSeconds: CAPTURE_SECONDS });
  const broken = vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(() => {
    throw new Error("encoder exploded");
  });

  const failed = await thumbnailer.render(packageOf(SOLID_RED));
  broken.mockRestore();
  const recovered = await thumbnailer.render(packageOf(SOLID_RED));
  thumbnailer.dispose();

  expect(failed).toEqual({
    ok: false,
    error: { kind: "encode-failed", message: "encoder exploded" },
  });
  expect(recovered.ok).toBe(true);
});
