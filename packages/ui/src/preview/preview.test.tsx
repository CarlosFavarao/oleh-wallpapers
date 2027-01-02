import { parseManifest } from "@oleh-wallpapers/engine";
import { render, screen } from "@testing-library/react";
import { afterEach, assert, expect, test, vi } from "vitest";
import { Preview } from "./preview";

afterEach(() => {
  vi.restoreAllMocks();
});

function renderWithoutWebGl(errorOverlay?: "shown" | "hidden") {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  const manifest = parseManifest({
    apiVersion: 1,
    id: "blank",
    name: "Blank",
    version: "1.0.0",
    author: "Me",
  });
  assert(manifest.ok);
  return render(
    <Preview
      manifest={manifest.value}
      code="export function main() { return ' '; }"
      params={{}}
      playback="playing"
      {...(errorOverlay ? { errorOverlay } : {})}
    />,
  );
}

test("shows the problem over the canvas by default", () => {
  renderWithoutWebGl();
  expect(screen.getByText("Can't draw")).toBeTruthy();
});

test("keeps the canvas bare when the error overlay is hidden", () => {
  const { container } = renderWithoutWebGl("hidden");
  expect(screen.queryByText("Can't draw")).toBeNull();
  expect(container.querySelector("[data-part='preview-overlay']")).toBeNull();
  expect(container.querySelector("[data-part='preview-frame']")?.getAttribute("data-state")).toBe(
    "stopped",
  );
});
