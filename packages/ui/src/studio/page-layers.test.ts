import { expect, it } from "vitest";
import { pageLayers } from "./page-layers";

it("leaves the whole page reachable when nothing is open", () => {
  expect(pageLayers({ libraryOpen: false, drawerOpen: false, fullscreen: "inline" })).toEqual({
    rail: false,
    gallery: "none",
    side: false,
  });
});

it("blocks everything behind the library panel, side panel included", () => {
  expect(pageLayers({ libraryOpen: true, drawerOpen: false, fullscreen: "inline" })).toEqual({
    rail: true,
    gallery: "page",
    side: true,
  });
});

it("blocks everything but the drawer while it is open", () => {
  expect(pageLayers({ libraryOpen: false, drawerOpen: true, fullscreen: "inline" })).toEqual({
    rail: true,
    gallery: "page",
    side: false,
  });
});

it("keeps only the stage reachable in either fullscreen mode", () => {
  for (const fullscreen of ["native", "window"] as const) {
    expect(pageLayers({ libraryOpen: false, drawerOpen: false, fullscreen })).toEqual({
      rail: true,
      gallery: "chrome",
      side: true,
    });
  }
});
