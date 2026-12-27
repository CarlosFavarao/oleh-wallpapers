import { parseManifest } from "@oleh-wallpapers/engine";
import { defaultTheme, ThemeProvider } from "@oleh-wallpapers/ui";
import plasmaCode from "@oleh-wallpapers/wallpapers/plasma/main.js?raw";
import plasmaManifestJson from "@oleh-wallpapers/wallpapers/plasma/manifest.json";
import { act, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Gallery } from "./gallery";
import { createStatusStore, type StatusStore } from "./status-store";

function plasmaManifest() {
  const result = parseManifest(plasmaManifestJson);
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
}

function renderGallery(width: number, statusStore: StatusStore) {
  const manifest = plasmaManifest();
  const ignorePreviewStatus: StatusStore = { ...statusStore, set: () => {} };
  render(
    <ThemeProvider theme={defaultTheme}>
      <div style={{ display: "grid", width: `${width}px`, height: "820px" }}>
        <Gallery
          manifest={manifest}
          code={plasmaCode}
          editingCopy={false}
          preview={{ manifest, code: plasmaCode, params: {} }}
          previewKey={0}
          onRestart={vi.fn()}
          playback="paused"
          onPlaybackChange={vi.fn()}
          statusStore={ignorePreviewStatus}
          actions={null}
          stageRef={null}
          stageMode="inline"
          inert="none"
        />
      </div>
    </ThemeProvider>,
  );
}

function labelBox(): { top: number; height: number } {
  const label = document.querySelector('[data-part="gallery-label"]');
  if (!label) throw new Error("gallery label not rendered");
  const { top, height } = label.getBoundingClientRect();
  return { top, height };
}

it.each([412, 768, 1100])(
  "keeps the label in place when the preview goes live at %ipx",
  async (width) => {
    const statusStore = createStatusStore();
    renderGallery(width, statusStore);
    await document.fonts.ready;
    expect(screen.getByText("Loading…")).toBeTruthy();
    const loading = labelBox();

    act(() => statusStore.set({ state: "running", cols: 104, rows: 40, fps: 60 }));

    expect(screen.getByText("104 × 40")).toBeTruthy();
    expect(labelBox()).toEqual(loading);
  },
);
