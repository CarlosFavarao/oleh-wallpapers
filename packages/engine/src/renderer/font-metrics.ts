import { FONT_FAMILY } from "./glyph-atlas";
import type { FontMetrics } from "./grid-layout";

const SAMPLE_SIZE = 100;

export function measureFontMetrics(): FontMetrics {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) throw new Error("2D canvas is not available");
  context.font = `${SAMPLE_SIZE}px ${FONT_FAMILY}`;
  const metrics = context.measureText("M");
  return {
    advance: metrics.width / SAMPLE_SIZE,
    lineHeight: (metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent) / SAMPLE_SIZE,
  };
}
