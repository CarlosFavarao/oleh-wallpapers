import type { GridSize } from "../grid-buffers";
import type { Manifest } from "../manifest/manifest";

export type FontMetrics = { advance: number; lineHeight: number };

export type GridLayout = GridSize & {
  aspect: number;
  cellWidth: number;
  cellHeight: number;
  fontSize: number;
};

export type GridLayoutInput = {
  width: number;
  height: number;
  devicePixelRatio: number;
  render: Manifest["render"];
  metrics: FontMetrics;
};

export function computeGridLayout(input: GridLayoutInput): GridLayout {
  const { devicePixelRatio, render, metrics } = input;
  const width = Math.max(1, input.width);
  const height = Math.max(1, input.height);

  const fontSize =
    render.cols === undefined
      ? render.fontSize * devicePixelRatio
      : width / render.cols / metrics.advance;
  const cols = render.cols ?? Math.max(1, Math.floor(width / (fontSize * metrics.advance)));
  const rows = Math.max(1, Math.floor(height / (fontSize * metrics.lineHeight)));

  const cellWidth = width / cols;
  const cellHeight = height / rows;
  return {
    cols,
    rows,
    aspect: cellWidth / cellHeight,
    cellWidth,
    cellHeight,
    fontSize,
  };
}
