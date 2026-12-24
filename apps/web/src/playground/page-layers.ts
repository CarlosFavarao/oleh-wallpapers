import type { FullscreenMode } from "./use-fullscreen";

export type GalleryInert = "none" | "page" | "chrome";

export type PageLayers = {
  readonly rail: boolean;
  readonly gallery: GalleryInert;
  readonly side: boolean;
};

export type OpenOverlays = {
  readonly libraryOpen: boolean;
  readonly drawerOpen: boolean;
  readonly fullscreen: FullscreenMode;
};

const FREE: PageLayers = { rail: false, gallery: "none", side: false };

export function pageLayers({ libraryOpen, drawerOpen, fullscreen }: OpenOverlays): PageLayers {
  if (libraryOpen) return { rail: true, gallery: "page", side: true };
  if (fullscreen !== "inline") return { rail: true, gallery: "chrome", side: true };
  if (drawerOpen) return { rail: true, gallery: "page", side: false };
  return FREE;
}
