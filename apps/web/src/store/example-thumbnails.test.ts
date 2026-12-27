import { type LibraryEntry, newWallpaperId } from "@oleh-wallpapers/ui";
import { assert, expect, test } from "vitest";
import { EXAMPLES } from "./bundled-wallpapers";
import { exampleThumbnailUrl } from "./example-thumbnails";
import { FIRST_EXAMPLE_ID } from "./seed";

function exampleEntry(index: number): LibraryEntry {
  const example = EXAMPLES[index];
  assert(example);
  return {
    id: `example-${example.id}` as LibraryEntry["id"],
    origin: "example",
    updatedAt: 1,
    pkg: structuredClone(example.load()),
  };
}

test("an untouched example shows the preview.webp of its folder", () => {
  expect(FIRST_EXAMPLE_ID).toBe("example-plasma");
  for (const [index, example] of EXAMPLES.entries()) {
    expect(exampleThumbnailUrl(exampleEntry(index)), example.id).toBe(example.previewUrl);
  }
});

test("an example whose content differs from the bundled one has no url", () => {
  const entry = exampleEntry(0);
  const changed = { ...entry, pkg: { ...entry.pkg, code: `${entry.pkg.code}\n// edited` } };
  expect(exampleThumbnailUrl(changed)).toBeUndefined();
});

test("a user wallpaper never gets an example url", () => {
  const entry = exampleEntry(0);
  expect(exampleThumbnailUrl({ ...entry, origin: "user", id: newWallpaperId() })).toBeUndefined();
});
