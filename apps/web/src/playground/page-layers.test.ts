import { expect, it } from "vitest";
import { pageLayers } from "./page-layers";

it("leaves the whole page reachable when nothing is open", () => {
  expect(pageLayers({ libraryOpen: false, drawerOpen: false })).toEqual({
    rail: false,
    gallery: "none",
    side: false,
  });
});

it("blocks everything behind the library panel, side panel included", () => {
  expect(pageLayers({ libraryOpen: true, drawerOpen: false })).toEqual({
    rail: true,
    gallery: "page",
    side: true,
  });
});

it("blocks everything but the drawer while it is open", () => {
  expect(pageLayers({ libraryOpen: false, drawerOpen: true })).toEqual({
    rail: true,
    gallery: "page",
    side: false,
  });
});
