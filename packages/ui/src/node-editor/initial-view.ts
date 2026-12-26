import type { NodeSpec } from "@oleh-wallpapers/engine";

export function estimateHeight(spec: NodeSpec): number {
  const rows = Math.max(spec.inputs.length, spec.outputs.length);
  return 40 + rows * 16 + 12 + (spec.inputs.length + spec.values.length) * 18;
}

export type FrameBox = {
  readonly id: string;
  readonly isOutput: boolean;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

export type FramePadding = {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
};

export type View = { readonly x: number; readonly y: number; readonly zoom: number };

export function isInView(
  box: Pick<FrameBox, "x" | "y" | "width" | "height">,
  view: View,
  size: { width: number; height: number },
  padding: FramePadding,
): boolean {
  const left = box.x * view.zoom + view.x;
  const top = box.y * view.zoom + view.y;
  const right = left + box.width * view.zoom;
  const bottom = top + box.height * view.zoom;
  return (
    left >= padding.left &&
    top >= padding.top &&
    right <= size.width - padding.right &&
    bottom <= size.height - padding.bottom
  );
}

export const MIN_ZOOM = 0.25;
export const SUBSET_ZOOM = 0.5;

export function initialFrame(
  boxes: readonly FrameBox[],
  size: { width: number; height: number },
  padding: FramePadding,
  smallestWholeZoom = MIN_ZOOM,
): readonly string[] | null {
  const output = boxes.find((box) => box.isOutput);
  if (!output || boxes.length === 0) return null;
  const availableWidth = size.width - padding.left - padding.right;
  const availableHeight = size.height - padding.top - padding.bottom;
  if (availableWidth <= 0 || availableHeight <= 0) return null;

  const left = Math.min(...boxes.map((box) => box.x));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const top = Math.min(...boxes.map((box) => box.y));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  const wholeZoom = Math.min(availableWidth / (right - left), availableHeight / (bottom - top));
  if (wholeZoom >= smallestWholeZoom) return null;

  const windowWidth = availableWidth / SUBSET_ZOOM;
  const windowHeight = availableHeight / SUBSET_ZOOM;
  const windowRight = output.x + output.width;
  const windowLeft = windowRight - windowWidth;
  const windowTop = output.y + output.height / 2 - windowHeight / 2;
  const windowBottom = windowTop + windowHeight;
  return boxes
    .filter(
      (box) =>
        box.isOutput ||
        (box.x >= windowLeft &&
          box.x + box.width <= windowRight &&
          box.y >= windowTop &&
          box.y + box.height <= windowBottom),
    )
    .map((box) => box.id);
}
