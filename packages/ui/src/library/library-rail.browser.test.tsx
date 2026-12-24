import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { createMemoryLibraryStore, type LibraryEntry } from "../library-store";
import { entryAt } from "../library-store/entry-fixture";
import { defaultTheme, ThemeProvider } from "../theme";
import { LibraryRail } from "./library-rail";

const ENTRIES = [entryAt(3, "Rain"), entryAt(2, "Fog"), entryAt(1, "Dust")];
const [ACTIVE] = ENTRIES as [LibraryEntry, ...LibraryEntry[]];

async function renderRail() {
  render(
    <ThemeProvider theme={defaultTheme}>
      <div style={{ height: 400 }}>
        <LibraryRail
          store={createMemoryLibraryStore(ENTRIES)}
          revision={0}
          activeId={ACTIVE.id}
          onOpen={vi.fn()}
          onCreate={vi.fn()}
          onChange={vi.fn()}
          onShowAll={vi.fn()}
          menuOpen={false}
        />
      </div>
    </ThemeProvider>,
  );
  await screen.findByRole("button", { name: "Dust" });
}

function ringOf(element: HTMLElement) {
  const style = getComputedStyle(element);
  return `${style.outlineColor}|${style.outlineOffset}|${style.boxShadow}`;
}

it("draws the focus ring of every thumbnail inside the scrolling list", async () => {
  await renderRail();
  const bounds = (document.querySelector("ul") as HTMLElement).getBoundingClientRect();

  for (const name of ["Rain", "Fog", "Dust"]) {
    await userEvent.tab();
    const thumb = screen.getByRole("button", { name });
    expect(document.activeElement).toBe(thumb);
    const box = thumb.getBoundingClientRect();
    const style = getComputedStyle(thumb);
    const reach = Number.parseFloat(style.outlineOffset) + Number.parseFloat(style.outlineWidth);
    expect(box.left - reach).toBeGreaterThanOrEqual(bounds.left);
    expect(box.right + reach).toBeLessThanOrEqual(bounds.right);
    expect(box.top - reach).toBeGreaterThanOrEqual(bounds.top);
  }
});

it("tells the active thumbnail, the focused one and both together apart", async () => {
  await renderRail();
  const active = screen.getByRole("button", { name: "Rain" });
  const other = screen.getByRole("button", { name: "Fog" });
  const restingActive = ringOf(active);

  await userEvent.tab();
  const focusedActive = ringOf(active);
  await userEvent.tab();
  const focusedOther = ringOf(other);

  expect(new Set([restingActive, focusedActive, focusedOther]).size).toBe(3);
});
