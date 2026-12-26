import { parseSprite, type Sprite } from "@oleh-wallpapers/engine";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { SpritesPanel } from "./sprites-panel";

async function pngFile(name: string, width = 16, height = 16): Promise<File> {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no 2d context");
  context.fillStyle = "#ff0000";
  context.fillRect(0, 0, width / 2, height);
  context.fillStyle = "#0000ff";
  context.fillRect(width / 2, 0, width / 2, height);
  const blob = await canvas.convertToBlob({ type: "image/png" });
  return new File([blob], name, { type: "image/png" });
}

function solid(name: string, color = "ff0000"): Sprite {
  const parsed = parseSprite(name, {
    spriteVersion: 1,
    width: 1,
    height: 1,
    chars: [" "],
    fg: ["------"],
    bg: [color],
  });
  if (!parsed.ok) throw new Error("fixture sprite should be valid");
  return parsed.value;
}

function Harness({
  initial = [],
  otherBytes = 0,
}: {
  initial?: readonly Sprite[];
  otherBytes?: number;
}) {
  const [sprites, setSprites] = useState(initial);
  return (
    <>
      <SpritesPanel sprites={sprites} onChange={setSprites} otherBytes={otherBytes} />
      <p data-testid="names">{sprites.map((sprite) => sprite.name).join(",")}</p>
    </>
  );
}

function names(): string {
  return screen.getByTestId("names").textContent ?? "";
}

function fileInput(): HTMLInputElement {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("missing file input");
  return input;
}

async function chooseFile(file: File): Promise<void> {
  fireEvent.change(fileInput(), { target: { files: [file] } });
}

function sizeText(): string {
  return document.querySelector('[data-part="sprite-size"]')?.textContent ?? "";
}

function nameFeedback(): HTMLElement {
  const id = nameInput().getAttribute("aria-describedby");
  const live = document.querySelector<HTMLElement>(
    `form[data-part="sprite-import"] p[aria-live="polite"]`,
  );
  if (!live) throw new Error("missing name feedback");
  return id ? (document.getElementById(id) ?? live) : live;
}

function nameInput(): HTMLInputElement {
  return screen.getByLabelText("Name");
}

async function importAndAdd(fileName: string, name?: string): Promise<void> {
  await chooseFile(await pngFile(fileName));
  await screen.findByRole("button", { name: "Add sprite" });
  if (name !== undefined) fireEvent.change(nameInput(), { target: { value: name } });
  fireEvent.click(screen.getByRole("button", { name: "Add sprite" }));
}

test("imports a PNG, previews it, and adds it with a name from the file", async () => {
  render(<Harness />);
  await chooseFile(await pngFile("Red Blue.png"));

  await screen.findByRole("img", { name: "Converted sprite preview" });
  expect(nameInput().value).toBe("red-blue");
  expect(sizeText()).toMatch(/48 × \d+ cells · [\d.]+ KB/);

  fireEvent.click(screen.getByRole("button", { name: "Add sprite" }));

  await waitFor(() => expect(names()).toBe("red-blue"));
  expect(screen.queryByRole("button", { name: "Add sprite" })).toBeNull();
  expect(screen.getByText('ctx.sprites["red-blue"]')).toBeTruthy();
  await waitFor(() =>
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Rename red-blue" })),
  );
});

test("changing mode and columns updates the converted size", async () => {
  render(<Harness />);
  await chooseFile(await pngFile("dot.png"));
  await screen.findByRole("button", { name: "Add sprite" });

  fireEvent.change(screen.getByLabelText("Columns"), { target: { value: "20" } });
  await waitFor(() => expect(sizeText()).toContain("20 × 10 cells"));

  fireEvent.click(screen.getByRole("radio", { name: "ASCII" }));
  await waitFor(() => expect(sizeText()).toContain("20 × 10 cells"));
  expect(screen.getByRole("radio", { name: "ASCII" }).getAttribute("aria-checked")).toBe("true");
});

test("says when columns were reduced to fit 200 rows", async () => {
  render(<Harness />);
  await chooseFile(await pngFile("tall.png", 8, 400));
  await screen.findByRole("button", { name: "Add sprite" });
  fireEvent.change(screen.getByLabelText("Columns"), { target: { value: "400" } });
  await screen.findByText(/Reduced to \d+ columns/);
});

test("rejects an invalid or repeated name and ties the message to the field", async () => {
  render(<Harness initial={[solid("hero")]} />);
  await chooseFile(await pngFile("hero.png"));
  await screen.findByRole("button", { name: "Add sprite" });
  expect(nameInput().value).toBe("hero-2");

  fireEvent.change(nameInput(), { target: { value: "Bad Name" } });
  const invalid = nameFeedback();
  expect(invalid.textContent).toContain("lowercase");
  expect(invalid.getAttribute("aria-live")).toBe("polite");
  expect(nameInput().getAttribute("aria-describedby")).toBe(invalid.id);
  expect(nameInput().getAttribute("aria-invalid")).toBe("true");
  expect((screen.getByRole("button", { name: "Add sprite" }) as HTMLButtonElement).disabled).toBe(
    true,
  );

  fireEvent.change(nameInput(), { target: { value: "hero" } });
  expect(nameFeedback().textContent).toContain("already exists");

  fireEvent.change(nameInput(), { target: { value: "hero-3" } });
  expect(nameFeedback().textContent).toBe("");
  expect(nameInput().getAttribute("aria-describedby")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Add sprite" }));
  await waitFor(() => expect(names()).toBe("hero,hero-3"));
});

test("cancelling the import with Escape returns focus to Import PNG", async () => {
  render(<Harness />);
  await chooseFile(await pngFile("a.png"));
  const form = await screen.findByRole("form", { name: "Import a.png" });
  fireEvent.keyDown(form, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("form")).toBeNull());
  await waitFor(() =>
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Import PNG" })),
  );
  expect(names()).toBe("");
});

test("refuses a file that is not a decodable PNG without throwing", async () => {
  render(<Harness />);
  await chooseFile(new File([new Uint8Array([1, 2, 3, 4])], "broken.png", { type: "image/png" }));
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("not a PNG");
  expect(screen.getByRole("button", { name: "Import PNG" }).getAttribute("aria-describedby")).toBe(
    alert.id,
  );
  expect(screen.queryByRole("form")).toBeNull();
});

test("a file that cannot be read gives an error and keeps Import PNG usable", async () => {
  render(<Harness />);
  const unreadable = new File(["x"], "gone.png", { type: "image/png" });
  vi.spyOn(unreadable, "slice").mockImplementation(() => {
    const blob = new Blob();
    vi.spyOn(blob, "arrayBuffer").mockRejectedValue(new DOMException("gone", "NotFoundError"));
    return blob;
  });
  await chooseFile(unreadable);
  expect((await screen.findByRole("alert")).textContent).toContain("not a PNG");
  expect((screen.getByRole("button", { name: "Import PNG" }) as HTMLButtonElement).disabled).toBe(
    false,
  );
});

test("refuses a file that is not a PNG by type", async () => {
  render(<Harness />);
  await chooseFile(new File(["x"], "photo.jpg", { type: "image/jpeg" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Only PNG");
});

test("blocks the 33rd sprite and says which limit it hit", async () => {
  const full = Array.from({ length: 32 }, (_, i) => solid(`s${i}`));
  render(<Harness initial={full} />);
  await chooseFile(await pngFile("extra.png"));
  const add = await screen.findByRole("button", { name: "Add sprite" });
  const alert = await screen.findByText(/at most 32 sprites/);
  expect((add as HTMLButtonElement).disabled).toBe(true);
  expect(add.getAttribute("aria-describedby")).toBe(alert.id);
});

test("renames a sprite, refusing repeated names", async () => {
  render(<Harness initial={[solid("one"), solid("two")]} />);
  fireEvent.click(screen.getByRole("button", { name: "Rename one" }));
  const field = screen.getByLabelText("New name for one");
  await waitFor(() => expect(document.activeElement).toBe(field));

  fireEvent.change(field, { target: { value: "two" } });
  expect(document.querySelector("[aria-live=polite]:not(:empty)")?.textContent).toContain(
    "already exists",
  );
  expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(true);

  fireEvent.change(field, { target: { value: "uno" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(names()).toBe("uno,two"));
  await waitFor(() =>
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Rename uno" })),
  );
});

test("deletes a sprite, moves focus to Undo, and undo restores it in place", async () => {
  render(<Harness initial={[solid("one"), solid("two"), solid("three")]} />);
  fireEvent.click(screen.getByRole("button", { name: "Delete two" }));

  expect(names()).toBe("one,three");
  const undo = screen.getByRole("button", { name: "Undo" });
  expect(screen.getByRole("status").textContent).toContain("Deleted two");
  await waitFor(() => expect(document.activeElement).toBe(undo));

  fireEvent.click(undo);
  expect(names()).toBe("one,two,three");
  expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  await waitFor(() =>
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Rename two" })),
  );
});

test("draws the thumbnail with the colors of the sprite", async () => {
  render(<Harness initial={[solid("red", "ff0000")]} />);
  const list = screen.getByRole("list", { name: "Sprites" });
  const canvas = within(list).getByRole("img", { name: "Thumbnail of red" }) as HTMLCanvasElement;
  const pixel = canvas.getContext("2d")?.getImageData(1, 1, 1, 1).data;
  expect(Array.from(pixel ?? [])).toEqual([255, 0, 0, 255]);
});

test("a sprite imported after other work shows up last and keeps working", async () => {
  render(<Harness initial={[solid("one")]} />);
  await importAndAdd("two.png");
  await waitFor(() => expect(names()).toBe("one,two"));
});

test("puts focus in the Name field when the import form opens", async () => {
  render(<Harness />);
  await chooseFile(await pngFile("focus.png"));
  await screen.findByRole("button", { name: "Add sprite" });
  await waitFor(() => expect(document.activeElement).toBe(nameInput()));
});

test("counts the rest of the package toward the package limit", async () => {
  render(<Harness otherBytes={5 * 1024 * 1024} />);
  await chooseFile(await pngFile("any.png"));
  const add = await screen.findByRole("button", { name: "Add sprite" });
  const alert = await screen.findByText(/package limit/);
  expect((add as HTMLButtonElement).disabled).toBe(true);
  expect(add.getAttribute("aria-describedby")).toBe(alert.id);
});

test("refuses a PNG whose header declares too many pixels without decoding it", async () => {
  const header = new Uint8Array(33);
  header.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(header.buffer);
  view.setUint32(16, 20000);
  view.setUint32(20, 20000);
  render(<Harness />);
  await chooseFile(new File([header], "huge.png", { type: "image/png" }));
  expect((await screen.findByRole("alert")).textContent).toContain("too large");
});

test("announces a copied reference in a polite live region", async () => {
  const writes: string[] = [];
  vi.spyOn(navigator.clipboard, "writeText").mockImplementation(async (text) => {
    writes.push(text);
  });
  render(<Harness initial={[solid("hero")]} />);
  const code = document.querySelector("code");
  expect(code?.getAttribute("translate")).toBe("no");
  fireEvent.click(screen.getByRole("button", { name: "Copy ctx.sprites.hero" }));
  await waitFor(() => expect(writes).toEqual(["ctx.sprites.hero"]));
  const live = document.querySelector('span[aria-live="polite"]');
  await waitFor(() => expect(live?.textContent).toBe("Copied ctx.sprites.hero"));
});
