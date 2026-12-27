import { parseManifest, writePackage } from "@oleh-wallpapers/engine";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, assert, beforeEach, expect, test, vi } from "vitest";
import {
  createMemoryLibraryStore,
  type LibraryEntry,
  type LibraryStore,
  newWallpaperId,
} from "../library-store";
import { LibraryPanel } from "./library-panel";
import { LibraryRail } from "./library-rail";
import { stubObjectUrls } from "./test-support";

function entryOf(
  id: string,
  name: string,
  origin: LibraryEntry["origin"] = "user",
  updatedAt = 1,
): LibraryEntry {
  const manifest = parseManifest({ apiVersion: 1, id, name, version: "1.2.0", author: "Me" });
  assert(manifest.ok, "expected a valid manifest");
  return {
    id: newWallpaperId(),
    origin,
    updatedAt,
    pkg: { manifest: manifest.value, code: "export default {};" },
  };
}

function packageFile(id: string, name: string): File {
  const manifest = parseManifest({ apiVersion: 1, id, name, version: "1.0.0", author: "Me" });
  assert(manifest.ok);
  const written = writePackage({ manifest: manifest.value, code: "export default {};" });
  assert(written.ok);
  return new File([written.value], `${id}.oleh`);
}

function panelProps(store: LibraryStore, extra: Partial<Parameters<typeof LibraryPanel>[0]> = {}) {
  return {
    store,
    revision: 0,
    activeId: null,
    onOpen: vi.fn(),
    onCreate: vi.fn(),
    onChange: vi.fn(),
    onClose: vi.fn(),
    ...extra,
  };
}

async function renderPanel(entries: LibraryEntry[], extra = {}) {
  const store = createMemoryLibraryStore(entries);
  const props = panelProps(store, extra);
  const view = render(<LibraryPanel {...props} />);
  await act(async () => {});
  return { store, props, ...view };
}

let urls: ReturnType<typeof stubObjectUrls>;

beforeEach(() => {
  urls = stubObjectUrls();
});

afterEach(() => {
  urls.restore();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("the panel lists a card per entry with name, author and version", async () => {
  await renderPanel([entryOf("rain", "Rain"), entryOf("plasma", "Plasma", "example", 2)]);
  const card = screen.getByRole("article", { name: "Rain" });
  expect(within(card).getByRole("heading", { name: "Rain" })).toBeTruthy();
  expect(card.textContent).toContain("Me");
  expect(card.textContent).toContain("1.2.0");
  expect(screen.getAllByRole("article")).toHaveLength(2);
});

test("a new revision reloads the panel", async () => {
  const store = createMemoryLibraryStore([entryOf("rain", "Rain")]);
  const props = panelProps(store);
  const { rerender } = render(<LibraryPanel {...props} />);
  await act(async () => {});
  await store.put(entryOf("plasma", "Plasma", "user", 2));
  rerender(<LibraryPanel {...props} revision={1} />);
  await act(async () => {});
  expect(screen.getAllByRole("article")).toHaveLength(2);
});

test("importing a valid .oleh adds a card and an invalid one shows the errors", async () => {
  await renderPanel([]);
  const input = screen.getByLabelText("Import .oleh file");
  const manifest = parseManifest({
    apiVersion: 1,
    id: "rain",
    name: "Rain",
    version: "1.0.0",
    author: "Me",
  });
  assert(manifest.ok);
  const written = writePackage({ manifest: manifest.value, code: "export default {};" });
  assert(written.ok);

  await act(async () => {
    fireEvent.change(input, { target: { files: [new File([written.value], "rain.oleh")] } });
  });
  expect(screen.getByRole("article", { name: "Rain" })).toBeTruthy();

  await act(async () => {
    fireEvent.change(input, { target: { files: [new File([new Uint8Array([1])], "bad.oleh")] } });
  });
  expect(screen.getByRole("alert").textContent).toContain("bad.oleh");
});

test("a colliding import asks to replace or keep both", async () => {
  await renderPanel([entryOf("rain", "Rain")]);
  const manifest = parseManifest({
    apiVersion: 1,
    id: "rain",
    name: "Rain",
    version: "2.0.0",
    author: "Me",
  });
  assert(manifest.ok);
  const written = writePackage({ manifest: manifest.value, code: "export default {};" });
  assert(written.ok);
  await act(async () => {
    fireEvent.change(screen.getByLabelText("Import .oleh file"), {
      target: { files: [new File([written.value], "rain.oleh")] },
    });
  });
  const prompt = screen.getByRole("group", { name: "Id collision" });
  await act(async () => {
    fireEvent.click(within(prompt).getByRole("button", { name: "Keep both" }));
  });
  expect(screen.getByRole("article", { name: "Rain (2)" })).toBeTruthy();
  expect(screen.queryByRole("group", { name: "Id collision" })).toBeNull();
});

test("export downloads the file with the manifest id and version", async () => {
  const downloads: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    downloads.push(this.download);
  });
  await renderPanel([entryOf("rain", "Rain")]);
  fireEvent.click(screen.getByRole("button", { name: "Export Rain" }));
  expect(downloads).toEqual(["rain-1.2.0.oleh"]);
});

test("duplicate adds a copy and duplicating the copy adds another", async () => {
  await renderPanel([entryOf("rain", "Rain")]);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Duplicate Rain" }));
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Duplicate Rain (copy)" }));
  });
  expect(screen.getAllByRole("article")).toHaveLength(3);
});

test("remove hides the card, undo brings it back, and the bar expires", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const { store } = await renderPanel([entryOf("rain", "Rain")]);

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Remove Rain" }));
  });
  expect(screen.queryByRole("article", { name: "Rain" })).toBeNull();
  expect(screen.getByRole("status").textContent).toContain("Removed Rain");

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  });
  expect(screen.getByRole("article", { name: "Rain" })).toBeTruthy();

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Remove Rain" }));
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(6000);
  });
  expect(screen.queryByRole("status")).toBeNull();
  const listed = await store.list();
  assert(listed.ok);
  expect(listed.value).toHaveLength(0);
});

test("an example has no Remove action", async () => {
  await renderPanel([entryOf("rain", "Rain", "example")]);
  expect(screen.queryByRole("button", { name: "Remove Rain" })).toBeNull();
  expect(screen.getByRole("button", { name: "Duplicate Rain" })).toBeTruthy();
});

test("an unavailable store shows its message", async () => {
  const store: LibraryStore = {
    list: async () => ({
      ok: false,
      error: { kind: "unavailable", message: "Storage is blocked." },
    }),
    get: async () => ({ ok: true, value: undefined }),
    put: async () => ({ ok: true, value: undefined }),
    remove: async () => ({ ok: true, value: undefined }),
    setPreview: async () => ({ ok: true, value: false }),
  };
  render(<LibraryPanel {...panelProps(store)} />);
  await act(async () => {});
  expect(screen.getByRole("alert").textContent).toContain("Storage is blocked.");
});

test("Escape on the panel closes it and focus returns to the opener", async () => {
  const opener = document.createElement("button");
  document.body.append(opener);
  opener.focus();
  const onClose = vi.fn();
  const { unmount } = await renderPanel([], { onClose });
  expect(document.activeElement).not.toBe(opener);
  const dialog = screen.getByRole("dialog", { name: "Library" });
  fireEvent.keyDown(dialog, { key: "Escape" });
  expect(onClose).toHaveBeenCalledTimes(1);
  unmount();
  expect(document.activeElement).toBe(opener);
  opener.remove();
});

test("an Escape that something inside already handled does not close the panel", async () => {
  const onClose = vi.fn();
  await renderPanel([entryOf("rain", "Rain")], { onClose });
  const button = screen.getByRole("button", { name: "Open Rain" });
  button.addEventListener("keydown", (event) => event.preventDefault());
  fireEvent.keyDown(button, { key: "Escape" });
  expect(onClose).not.toHaveBeenCalled();
});

test("Remove moves focus to Undo", async () => {
  await renderPanel([entryOf("rain", "Rain")]);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Remove Rain" }));
  });
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Undo" }));
});

test("a pending collision takes focus and blocks another import", async () => {
  await renderPanel([entryOf("rain", "Rain")]);
  await act(async () => {
    fireEvent.change(screen.getByLabelText("Import .oleh file"), {
      target: { files: [packageFile("rain", "Rain")] },
    });
  });
  const prompt = screen.getByRole("group", { name: "Id collision" });
  expect(prompt.contains(document.activeElement)).toBe(true);
  expect(screen.getByRole("button", { name: "Import .oleh" }).hasAttribute("disabled")).toBe(true);
});

test("Open and New wallpaper call their callbacks", async () => {
  const entry = entryOf("rain", "Rain");
  const { props } = await renderPanel([entry]);
  fireEvent.click(screen.getByRole("button", { name: "Open Rain" }));
  expect(props.onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: entry.id }));
  fireEvent.click(screen.getByRole("button", { name: "New wallpaper" }));
  expect(props.onCreate).toHaveBeenCalledTimes(1);
});

test("the rail shows a labelled thumbnail per entry and marks the active one", async () => {
  const rain = entryOf("rain", "Rain");
  const store = createMemoryLibraryStore([rain, entryOf("plasma", "Plasma", "example", 2)]);
  const onOpen = vi.fn();
  const onCreate = vi.fn();
  const onShowAll = vi.fn();
  render(
    <LibraryRail
      store={store}
      revision={0}
      activeId={rain.id}
      onOpen={onOpen}
      onCreate={onCreate}
      onChange={() => {}}
      onShowAll={onShowAll}
      menuOpen={false}
    />,
  );
  await act(async () => {});
  const active = screen.getByRole("button", { name: "Rain" });
  expect(active.getAttribute("aria-current")).toBe("true");
  expect(active.getAttribute("title")).toBe("Rain");
  expect(screen.getByRole("button", { name: "Plasma" }).getAttribute("aria-current")).toBe("false");

  fireEvent.click(active);
  expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: rain.id }));
  fireEvent.click(screen.getByRole("button", { name: "New wallpaper" }));
  expect(onCreate).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "All wallpapers" }));
  expect(onShowAll).toHaveBeenCalledTimes(1);
});

function Layout({ store }: { store: LibraryStore }) {
  const [revision, setRevision] = useState(0);
  const shared = {
    store,
    revision,
    activeId: null,
    onOpen: () => {},
    onCreate: () => {},
    onChange: () => setRevision((value) => value + 1),
  };
  return (
    <>
      <LibraryRail {...shared} onShowAll={() => {}} menuOpen={false} />
      <LibraryPanel {...shared} onClose={() => {}} />
    </>
  );
}

test("after Keep both in the panel the rail shows the new entry", async () => {
  const store = createMemoryLibraryStore([entryOf("rain", "Rain")]);
  render(<Layout store={store} />);
  await act(async () => {});
  const rail = screen.getByRole("navigation", { name: "Library" });
  expect(within(rail).getAllByRole("button", { name: /^Rain/ })).toHaveLength(1);

  await act(async () => {
    fireEvent.change(screen.getByLabelText("Import .oleh file"), {
      target: { files: [packageFile("rain", "Rain")] },
    });
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Keep both" }));
  });
  expect(within(rail).getByRole("button", { name: "Rain (2)" })).toBeTruthy();
});

test("focus stays inside the panel after Undo so Escape still closes it", async () => {
  const onClose = vi.fn();
  await renderPanel([entryOf("rain", "Rain")], { onClose });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Remove Rain" }));
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  });
  const dialog = screen.getByRole("dialog", { name: "Library" });
  expect(dialog.contains(document.activeElement)).toBe(true);
});

test("the bar expiring does not steal focus that is somewhere else", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const elsewhere = document.createElement("button");
  document.body.append(elsewhere);
  await renderPanel([entryOf("rain", "Rain")]);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Remove Rain" }));
  });
  elsewhere.focus();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(6000);
  });
  expect(screen.queryByRole("status")).toBeNull();
  expect(document.activeElement).toBe(elsewhere);
  elsewhere.remove();
});

test("the file input is disabled while a collision is pending", async () => {
  await renderPanel([entryOf("rain", "Rain")]);
  const input = screen.getByLabelText("Import .oleh file");
  expect(input.hasAttribute("disabled")).toBe(false);
  await act(async () => {
    fireEvent.change(input, { target: { files: [packageFile("rain", "Rain")] } });
  });
  expect(input.hasAttribute("disabled")).toBe(true);
});

test("Dismiss clears the notice about a store that failed to load", async () => {
  const store: LibraryStore = {
    list: async () => ({
      ok: false,
      error: { kind: "unavailable", message: "Storage is blocked." },
    }),
    get: async () => ({ ok: true, value: undefined }),
    put: async () => ({ ok: true, value: undefined }),
    remove: async () => ({ ok: true, value: undefined }),
    setPreview: async () => ({ ok: true, value: false }),
  };
  render(<LibraryPanel {...panelProps(store)} />);
  await act(async () => {});
  fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
  expect(screen.queryByRole("alert")).toBeNull();
});

test("the panel is a modal dialog", async () => {
  await renderPanel([]);
  expect(screen.getByRole("dialog", { name: "Library" }).getAttribute("aria-modal")).toBe("true");
});

test("the active card is marked as current", async () => {
  const rain = entryOf("rain", "Rain");
  const fog = entryOf("fog", "Fog");
  await renderPanel([rain, fog], { activeId: rain.id });
  expect(screen.getByRole("article", { name: "Rain" }).getAttribute("aria-current")).toBe("true");
  expect(screen.getByRole("article", { name: "Fog" }).hasAttribute("aria-current")).toBe(false);
});

test("the new wallpaper button announces the menu it opens", async () => {
  const store = createMemoryLibraryStore([]);
  const props = { store, revision: 0, activeId: null, onOpen: vi.fn(), onCreate: vi.fn() };
  const { rerender } = render(
    <LibraryRail {...props} onChange={() => {}} onShowAll={() => {}} menuOpen={false} />,
  );
  await act(async () => {});
  const plus = screen.getByRole("button", { name: "New wallpaper" });
  expect(plus.getAttribute("aria-haspopup")).toBe("menu");
  expect(plus.getAttribute("aria-expanded")).toBe("false");
  rerender(<LibraryRail {...props} onChange={() => {}} onShowAll={() => {}} menuOpen />);
  expect(plus.getAttribute("aria-expanded")).toBe("true");
});

test("a storage problem on the rail can be read with the keyboard or a tap", async () => {
  const store: LibraryStore = {
    list: async () => ({
      ok: false,
      error: { kind: "quota", message: "Storage is full." },
    }),
    get: async () => ({ ok: true, value: undefined }),
    put: async () => ({ ok: true, value: undefined }),
    remove: async () => ({ ok: true, value: undefined }),
    setPreview: async () => ({ ok: true, value: false }),
  };
  render(
    <LibraryRail
      store={store}
      revision={0}
      activeId={null}
      onOpen={() => {}}
      onCreate={() => {}}
      onChange={() => {}}
      onShowAll={() => {}}
      menuOpen={false}
    />,
  );
  await act(async () => {});
  const problem = screen.getByRole("button", { name: "Library is full" });
  expect(problem.getAttribute("aria-expanded")).toBe("false");

  fireEvent.click(problem);
  expect(problem.getAttribute("aria-expanded")).toBe("true");
  const detailsId = problem.getAttribute("aria-controls") ?? "";
  expect(document.getElementById(detailsId)?.textContent).toContain("Storage is full.");

  fireEvent.keyDown(problem, { key: "Escape" });
  expect(problem.getAttribute("aria-expanded")).toBe("false");
});

test("the card keeps the separator with the version and marks the version as untranslatable", async () => {
  await renderPanel([entryOf("rain", "Rain")]);
  const meta = screen.getByRole("article", { name: "Rain" }).querySelector("p");
  expect(meta?.textContent).toBe("Me ·\u00a01.2.0");
  expect(meta?.querySelector("[translate=no]")?.textContent).toBe("1.2.0");
});
