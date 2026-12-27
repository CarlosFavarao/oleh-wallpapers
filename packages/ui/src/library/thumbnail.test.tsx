import { parseManifest, type WallpaperPackage } from "@oleh-wallpapers/engine";
import { render } from "@testing-library/react";
import { afterEach, assert, beforeEach, expect, test } from "vitest";
import { type LibraryEntry, newWallpaperId } from "../library-store";
import { stubObjectUrls } from "./test-support";
import { textThumbnailCells } from "./text-thumbnail";
import { Thumbnail } from "./thumbnail";

function entryOf(
  id: string,
  extra: Partial<WallpaperPackage> = {},
  updatedAt = 1,
  entryId = newWallpaperId(),
): LibraryEntry {
  const manifest = parseManifest({
    apiVersion: 1,
    id,
    name: id,
    version: "1.0.0",
    author: "Me",
    render: { background: "#102030", foreground: "#ffeedd" },
  });
  assert(manifest.ok, "expected a valid manifest");
  return {
    id: entryId,
    origin: "user",
    updatedAt,
    pkg: { manifest: manifest.value, code: "", ...extra },
  };
}

function textOf(container: HTMLElement): string {
  return container.querySelector("[data-part=thumbnail]")?.textContent ?? "";
}

let urls: ReturnType<typeof stubObjectUrls>;

beforeEach(() => {
  urls = stubObjectUrls();
});

afterEach(() => {
  urls.restore();
});

test("the text thumbnail is the same for the same id and differs between ids", () => {
  const first = render(<Thumbnail entry={entryOf("rain")} size={44} />);
  const second = render(<Thumbnail entry={entryOf("rain")} size={96} />);
  const other = render(<Thumbnail entry={entryOf("plasma")} size={44} />);
  expect(textOf(first.container)).toBe(textOf(second.container));
  expect(textOf(first.container)).not.toBe(textOf(other.container));
  expect(textThumbnailCells("rain")).toEqual(textThumbnailCells("rain"));
});

test("the text thumbnail uses the manifest colors", () => {
  const { container } = render(<Thumbnail entry={entryOf("rain")} size={44} />);
  const frame = container.querySelector<HTMLElement>("[data-part=thumbnail]");
  expect(frame?.style.background).toContain("rgb(16, 32, 48)");
  expect(frame?.style.color).toBe("rgb(255, 238, 221)");
});

test("a preview image has dimensions and an empty alt, and its object URL is revoked on unmount", () => {
  const entry = entryOf("rain", { preview: new Uint8Array([1, 2, 3]) });
  const { container, unmount } = render(<Thumbnail entry={entry} size={44} />);
  const image = container.querySelector("img");
  expect(image?.getAttribute("src")).toBe("blob:test");
  expect(image?.getAttribute("alt")).toBe("");
  expect(image?.getAttribute("width")).toBe("44");
  expect(image?.getAttribute("height")).toBe("44");
  unmount();
  expect(urls.revoke).toHaveBeenCalledWith("blob:test");
});

test("a reload that returns an unchanged entry keeps the same object URL", () => {
  const entryId = newWallpaperId();
  const first = entryOf("rain", { preview: new Uint8Array([1, 2, 3]) }, 5, entryId);
  const reloaded = entryOf("rain", { preview: new Uint8Array([1, 2, 3]) }, 5, entryId);
  const { rerender } = render(<Thumbnail entry={first} size={44} />);
  rerender(<Thumbnail entry={reloaded} size={44} />);
  expect(urls.create).toHaveBeenCalledTimes(1);
  expect(urls.revoke).not.toHaveBeenCalled();

  const updated = entryOf("rain", { preview: new Uint8Array([9]) }, 6, entryId);
  rerender(<Thumbnail entry={updated} size={44} />);
  expect(urls.create).toHaveBeenCalledTimes(2);
  expect(urls.revoke).toHaveBeenCalledTimes(1);
});

test("a preview that changes while updatedAt stays the same replaces the image", () => {
  const entryId = newWallpaperId();
  const first = entryOf("rain", { preview: new Uint8Array([1, 2, 3]) }, 5, entryId);
  const regenerated = entryOf("rain", { preview: new Uint8Array([4, 5, 6]) }, 5, entryId);
  const { rerender } = render(<Thumbnail entry={first} size={44} />);
  rerender(<Thumbnail entry={regenerated} size={44} />);
  expect(urls.create).toHaveBeenCalledTimes(2);
  expect(urls.revoke).toHaveBeenCalledTimes(1);
});

test("an entry without bytes shows the image from the url, sized to avoid layout shift", () => {
  const { container } = render(
    <Thumbnail entry={entryOf("rain")} size={44} urlFor={() => "/assets/preview.webp"} />,
  );
  const image = container.querySelector("img");
  expect(image?.getAttribute("src")).toBe("/assets/preview.webp");
  expect(image?.getAttribute("width")).toBe("44");
  expect(image?.getAttribute("height")).toBe("44");
  expect(container.querySelector("[data-kind=text]")).toBeNull();
});

test("preview bytes win over the url and an unknown url falls back to text", () => {
  const withBytes = render(
    <Thumbnail
      entry={entryOf("rain", { preview: new Uint8Array([1]) })}
      size={44}
      urlFor={() => "/assets/preview.webp"}
    />,
  );
  expect(withBytes.container.querySelector("img")?.getAttribute("src")).toBe("blob:test");
  const text = render(<Thumbnail entry={entryOf("plasma")} size={44} urlFor={() => undefined} />);
  expect(text.container.querySelector("[data-kind=text]")).not.toBeNull();
});
