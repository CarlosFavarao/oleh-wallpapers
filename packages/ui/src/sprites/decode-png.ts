import type { RgbaImage } from "@oleh-wallpapers/engine";

export type DecodeResult = { ok: true; image: RgbaImage } | { ok: false; message: string };

export type DecodeImage = (file: File) => Promise<DecodeResult>;

const MAX_PIXELS = 16_000_000;
const HEADER_BYTES = 24;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const TOO_LARGE = "This image is too large to convert. Resize it first.";
const UNREADABLE = "This file is not a PNG the browser can read. Pick another image.";

export const decodePng: DecodeImage = async (file) => {
  if (file.type !== "image/png") {
    return { ok: false, message: "Only PNG images can be imported. Pick a .png file." };
  }
  try {
    const header = new DataView(await file.slice(0, HEADER_BYTES).arrayBuffer());
    if (
      header.byteLength < HEADER_BYTES ||
      PNG_SIGNATURE.some((b, i) => header.getUint8(i) !== b)
    ) {
      return { ok: false, message: UNREADABLE };
    }
    if (header.getUint32(16) * header.getUint32(20) > MAX_PIXELS) {
      return { ok: false, message: TOO_LARGE };
    }
    const bitmap = await createImageBitmap(file);
    try {
      const { width, height } = bitmap;
      const context = new OffscreenCanvas(width, height).getContext("2d", {
        willReadFrequently: true,
      });
      if (!context) return { ok: false, message: UNREADABLE };
      context.drawImage(bitmap, 0, 0);
      const { data } = context.getImageData(0, 0, width, height);
      return { ok: true, image: { width, height, data } };
    } finally {
      bitmap.close();
    }
  } catch {
    return { ok: false, message: UNREADABLE };
  }
};
