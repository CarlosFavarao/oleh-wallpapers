import { type Manifest, parseManifest } from "@oleh-wallpapers/engine";
import { StrictMode, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { LibraryPanel, LibraryRail } from "../src/library";
import {
  createMemoryLibraryStore,
  type LibraryEntry,
  type LibraryStore,
  newWallpaperId,
} from "../src/library-store";
import { Button } from "../src/primitives";
import { defaultTheme, ThemeProvider } from "../src/theme";

function manifestOf(id: string, name: string, render: Record<string, string>): Manifest {
  const parsed = parseManifest({
    apiVersion: 1,
    id,
    name,
    version: "1.0.0",
    author: "Oleh",
    render,
  });
  if (!parsed.ok) throw new Error(`invalid specimen manifest ${id}`);
  return parsed.value;
}

function entryOf(
  id: string,
  name: string,
  origin: LibraryEntry["origin"],
  updatedAt: number,
  render: Record<string, string>,
  preview?: Uint8Array<ArrayBuffer>,
): LibraryEntry {
  const pkg = { manifest: manifestOf(id, name, render), code: "export default {};" };
  return {
    id: newWallpaperId(),
    origin,
    updatedAt,
    pkg: preview ? { ...pkg, preview } : pkg,
  };
}

async function makePreview(): Promise<Uint8Array<ArrayBuffer>> {
  const canvas = document.createElement("canvas");
  canvas.width = 88;
  canvas.height = 88;
  const context = canvas.getContext("2d");
  if (context) {
    const gradient = context.createLinearGradient(0, 0, 88, 88);
    gradient.addColorStop(0, "#1e3a8a");
    gradient.addColorStop(1, "#f59e0b");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 88, 88);
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp"));
  return new Uint8Array(blob ? await blob.arrayBuffer() : new ArrayBuffer(0));
}

function failingPuts(store: LibraryStore, failing: { current: boolean }): LibraryStore {
  return {
    ...store,
    put: async (entry) =>
      failing.current
        ? { ok: false, error: { kind: "quota", message: "The browser storage is full." } }
        : store.put(entry),
  };
}

function Specimen({ initial }: { initial: LibraryEntry[] }) {
  const quotaError = useRef(false);
  const store = useMemo(
    () => failingPuts(createMemoryLibraryStore(initial), quotaError),
    [initial],
  );
  const [panelOpen, setPanelOpen] = useState(false);
  const [activeId, setActiveId] = useState(initial[0]?.id ?? null);
  const [revision, setRevision] = useState(0);
  const [quota, setQuota] = useState(false);

  const bumpRevision = () => setRevision((value) => value + 1);

  useEffect(() => {
    quotaError.current = quota;
  }, [quota]);

  return (
    <div style={{ display: "flex", height: "100vh", position: "relative" }}>
      <LibraryRail
        store={store}
        revision={revision}
        activeId={activeId}
        onOpen={(entry) => setActiveId(entry.id)}
        onCreate={() => setRevision((value) => value + 1)}
        onChange={bumpRevision}
        onShowAll={() => setPanelOpen(true)}
        menuOpen={false}
      />
      <main style={{ flex: 1, padding: "var(--space-8)" }}>
        <h1 style={{ font: "italic 400 var(--text-display) / 1.1 var(--font-display)", margin: 0 }}>
          Library specimen
        </h1>
        <p>Active: {activeId ?? "none"}</p>
        <div style={{ display: "flex", gap: "var(--space-2)" }}>
          <Button onClick={() => setPanelOpen(true)}>Open library</Button>
          <Button onClick={() => setQuota((value) => !value)}>
            {quota ? "Stop quota error" : "Simulate quota error"}
          </Button>
          <Button onClick={() => setRevision((value) => value + 1)}>Bump revision</Button>
        </div>
      </main>
      {panelOpen ? (
        <div
          style={{ position: "absolute", inset: "0 0 0 72px", background: "var(--color-surface)" }}
        >
          <LibraryPanel
            store={store}
            revision={revision}
            activeId={activeId}
            onOpen={(entry) => {
              setActiveId(entry.id);
              setPanelOpen(false);
            }}
            onCreate={() => setRevision((value) => value + 1)}
            onChange={bumpRevision}
            onClose={() => setPanelOpen(false)}
          />
        </div>
      ) : null}
    </div>
  );
}

async function mount() {
  const container = document.getElementById("root");
  if (!container) throw new Error("missing #root");
  const preview = await makePreview();
  const initial = [
    entryOf("plasma", "Plasma", "example", 1, { background: "#120a1f", foreground: "#ff7ad9" }),
    entryOf("rain", "Rain", "example", 2, { background: "#04110a", foreground: "#4ade80" }),
    entryOf("night-sky", "Night sky", "user", 3, { background: "#0b1020", foreground: "#cbd5e1" }),
    entryOf("sunset", "Sunset", "user", 4, {}, preview),
  ];
  createRoot(container).render(
    <StrictMode>
      <ThemeProvider theme={defaultTheme}>
        <Specimen initial={initial} />
      </ThemeProvider>
    </StrictMode>,
  );
}

void mount();
