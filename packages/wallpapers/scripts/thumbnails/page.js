import { parseSprite } from "@oleh-wallpapers/engine";
import { createThumbnailer } from "../../../ui/src/library/render-thumbnail.ts";

const CHUNK = 0x8000;

function toBase64(bytes) {
  let binary = "";
  for (let start = 0; start < bytes.length; start += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(start, start + CHUNK));
  }
  return btoa(binary);
}

function sprites(files) {
  return files.map(({ name, file }) => {
    const parsed = parseSprite(name, file);
    if (!parsed.ok) throw new Error(`Invalid sprite ${name}`);
    return parsed.value;
  });
}

window.renderThumbnails = async (packages) => {
  const thumbnailer = createThumbnailer();
  try {
    const results = [];
    for (const { name, manifest, code, spriteFiles } of packages) {
      const rendered = await thumbnailer.render({ manifest, code, sprites: sprites(spriteFiles) });
      results.push(
        rendered.ok
          ? { name, base64: toBase64(rendered.value) }
          : { name, error: rendered.error.message },
      );
    }
    return results;
  } finally {
    thumbnailer.dispose();
  }
};
window.renderThumbnailsReady = true;
