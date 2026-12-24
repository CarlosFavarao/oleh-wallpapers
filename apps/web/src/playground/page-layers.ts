export type GalleryInert = "none" | "page";

export type PageLayers = {
  readonly rail: boolean;
  readonly gallery: GalleryInert;
  readonly side: boolean;
};

export type OpenOverlays = {
  readonly libraryOpen: boolean;
  readonly drawerOpen: boolean;
};

const FREE: PageLayers = { rail: false, gallery: "none", side: false };

export function pageLayers({ libraryOpen, drawerOpen }: OpenOverlays): PageLayers {
  if (libraryOpen) return { rail: true, gallery: "page", side: true };
  if (drawerOpen) return { rail: true, gallery: "page", side: false };
  return FREE;
}
