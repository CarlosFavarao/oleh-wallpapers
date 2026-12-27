const PREVIEW_QUALITY = 0.92;

export type PreviewDecoder = (url: string) => Promise<Uint8Array<ArrayBuffer> | undefined>;

export async function decodePreviewUrl(url: string): Promise<Uint8Array<ArrayBuffer> | undefined> {
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext("2d")?.drawImage(image, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", PREVIEW_QUALITY),
    );
    return blob?.type === "image/webp" ? new Uint8Array(await blob.arrayBuffer()) : undefined;
  } catch {
    return undefined;
  }
}
