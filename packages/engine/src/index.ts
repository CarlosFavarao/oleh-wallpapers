export type {
  InputSpec,
  NodeCategory,
  NodeSpec,
  NodeType,
  OutputSpec,
  PortType,
  ValueSpec,
} from "./graph/catalog";
export { NODE_CATALOG, outputType } from "./graph/catalog";
export { validateGraph } from "./graph/check-graph";
export { compileGraph } from "./graph/compile-graph";
export type {
  GradientStop,
  Graph,
  GraphEdge,
  GraphError,
  GraphGroup,
  GraphNode,
  GraphValue,
  GroupId,
  GroupInputPort,
  GroupOutputPort,
  NodeId,
  PortRef,
} from "./graph/graph";
export { parseGraph } from "./graph/graph";
export type { GraphRates, PortRate, Rate } from "./graph/rate";
export { graphRates } from "./graph/rate";
export type { GridBuffers, GridSize } from "./grid-buffers";
export type {
  Manifest,
  ManifestError,
  ParamSpec,
  ParamValue,
  ParamValues,
} from "./manifest/manifest";
export { parseManifest, resolveParams } from "./manifest/manifest";
export { paramsDeclaration } from "./manifest/params-declaration";
export type { PackageError, WallpaperPackage } from "./package/package";
export { readPackage, writePackage } from "./package/package";
export type { ResizeInput } from "./renderer/glyph-renderer";
export { GlyphRenderer } from "./renderer/glyph-renderer";
export type { GridLayout } from "./renderer/grid-layout";
export type { Result } from "./result";
export type { GridShape, RuntimeError } from "./runtime/protocol";
export type { StopReason, WallpaperHostOptions } from "./runtime/wallpaper-host";
export { WallpaperHost } from "./runtime/wallpaper-host";
export type {
  ConvertError,
  ConvertedSprite,
  ConvertOptions,
  RgbaImage,
} from "./sprite/convert";
export {
  DEFAULT_ALPHA_THRESHOLD,
  DEFAULT_CELL_ASPECT,
  DEFAULT_RAMP,
  imageToSprite,
} from "./sprite/convert";
export type { Sprite, SpriteError, SpriteFile } from "./sprite/sprite";
export { encodeSprite, parseSprite } from "./sprite/sprite";

export const API_VERSION = 1;
