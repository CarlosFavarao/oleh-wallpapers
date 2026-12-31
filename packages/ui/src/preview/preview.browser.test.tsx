import {
  GlyphRenderer,
  type Manifest,
  parseManifest,
  parseSprite,
  type Sprite,
  WallpaperHost,
} from "@oleh-wallpapers/engine";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { Preview, type PreviewProps } from "./preview";

function manifestOf(params: Record<string, unknown> = {}): Manifest {
  const parsed = parseManifest({
    apiVersion: 1,
    id: "preview-test",
    name: "Preview test",
    version: "1.0.0",
    author: "test",
    render: { fps: 60, background: "#000000" },
    params,
  });
  if (!parsed.ok) throw new Error("test manifest should be valid");
  return parsed.value;
}

const MANIFEST = manifestOf({
  speed: { type: "number", label: "Speed", min: 0, max: 10, default: 1 },
  style: {
    type: "select",
    label: "Style",
    options: ["thin", "heavy"],
    default: "thin",
    restart: true,
  },
});

const SOLID = `export function main() {
  return { char: "@", fg: "#ffffff", bg: "#ff0000" };
}`;

const THROWING = `export function main() {
  const x = 1;
  throw new Error("boom");
}`;

const FOREVER = `export function main() {
  while (true) {}
}`;

const FRAME = { width: 480, height: 270 };

function renderPreview(overrides: Partial<PreviewProps> = {}) {
  const props: PreviewProps = {
    manifest: MANIFEST,
    code: SOLID,
    params: {},
    playback: "playing",
    ...overrides,
  };
  const view = render(
    <div style={FRAME}>
      <Preview {...props} />
    </div>,
  );
  const update = (next: Partial<PreviewProps>) => {
    Object.assign(props, next);
    view.rerender(
      <div style={FRAME}>
        <Preview {...props} />
      </div>,
    );
  };
  return { ...view, update };
}

function canvasOf(container: HTMLElement): HTMLCanvasElement {
  const canvas = container.querySelector("canvas");
  if (!canvas) throw new Error("missing canvas");
  return canvas;
}

function readCenterPixel(canvas: HTMLCanvasElement): number[] {
  const probe = document.createElement("canvas");
  probe.width = canvas.width;
  probe.height = canvas.height;
  const context = probe.getContext("2d");
  if (!context) throw new Error("no 2d context");
  context.drawImage(canvas, 0, 0);
  const { data } = context.getImageData(
    Math.floor(canvas.width / 2),
    Math.floor(canvas.height / 2),
    1,
    1,
  );
  return Array.from(data);
}

function isLit(canvas: HTMLCanvasElement): boolean {
  const [red = 0, green = 0, blue = 0] = readCenterPixel(canvas);
  return red + green + blue > 0;
}

function watchLitDraws(): { readonly lit: boolean } {
  const watch = { lit: false };
  const originalDraw = WebGL2RenderingContext.prototype.drawArrays;
  vi.spyOn(WebGL2RenderingContext.prototype, "drawArrays").mockImplementation(function (
    this: WebGL2RenderingContext,
    ...args: Parameters<WebGL2RenderingContext["drawArrays"]>
  ) {
    originalDraw.apply(this, args);
    if (isLit(this.canvas as HTMLCanvasElement)) watch.lit = true;
  });
  return watch;
}

afterEach(() => vi.restoreAllMocks());

test("draws the wallpaper into a labelled canvas inside the frame", async () => {
  const draws = watchLitDraws();
  const { container } = renderPreview();
  const canvas = canvasOf(container);
  expect(canvas.getAttribute("role")).toBe("img");
  expect(canvas.getAttribute("aria-label")).toBe("Preview test");
  expect(container.querySelector('[data-part="preview-frame"]')).not.toBeNull();
  await vi.waitFor(() => expect(draws.lit).toBe(true), { timeout: 5000 });
});

test("shows the message and a go-to-line action for an error in main", async () => {
  const onGoToLine = vi.fn();
  renderPreview({ code: THROWING, onGoToLine });
  const alert = await screen.findByRole("alert", {}, { timeout: 5000 });
  expect(alert.textContent).toContain("boom");
  const action = screen.getByRole("button", { name: "Go to line 3" });
  fireEvent.click(action);
  expect(onGoToLine).toHaveBeenCalledWith(3);
});

test("reports a problem with its line, then null once it is fixed", async () => {
  const onProblem = vi.fn();
  const { update } = renderPreview({ code: THROWING, onProblem });
  await vi.waitFor(() => expect(onProblem).toHaveBeenCalledWith({ message: "boom", line: 3 }), {
    timeout: 5000,
  });
  update({ code: SOLID });
  await vi.waitFor(() => expect(onProblem).toHaveBeenLastCalledWith(null), { timeout: 5000 });
});

test("reports no line for a problem without one", async () => {
  const onProblem = vi.fn();
  renderPreview({ code: FOREVER, onProblem });
  await vi.waitFor(
    () =>
      expect(onProblem).toHaveBeenCalledWith({
        message: expect.stringContaining("took too long"),
        line: null,
      }),
    { timeout: 15000 },
  );
}, 20000);

test("stops a wallpaper that never returns and says so", async () => {
  renderPreview({ code: FOREVER });
  const alert = await screen.findByRole("alert", {}, { timeout: 15000 });
  expect(alert.textContent).toContain("took too long");
  expect(alert.textContent).toContain("infinite loop");
}, 20000);

test("changing the code clears the overlay and draws again", async () => {
  const { update } = renderPreview({ code: THROWING });
  await screen.findByRole("alert", {}, { timeout: 5000 });
  const draws = watchLitDraws();
  update({ code: SOLID });
  await vi.waitFor(() => expect(screen.queryByRole("alert")).toBeNull(), { timeout: 5000 });
  await vi.waitFor(() => expect(draws.lit).toBe(true), { timeout: 5000 });
});

async function expectNoNewHostOrDarkFrame(paramsList: Record<string, unknown>[]): Promise<void> {
  const workers = vi.spyOn(globalThis, "Worker");
  const originalDraw = WebGL2RenderingContext.prototype.drawArrays;
  let draws = 0;
  let dark = 0;
  vi.spyOn(WebGL2RenderingContext.prototype, "drawArrays").mockImplementation(function (
    this: WebGL2RenderingContext,
    ...args: Parameters<WebGL2RenderingContext["drawArrays"]>
  ) {
    originalDraw.apply(this, args);
    draws += 1;
    if (!isLit(this.canvas as HTMLCanvasElement)) dark += 1;
  });
  const { update } = renderPreview({ params: { speed: 1, style: "thin" } });
  await vi.waitFor(() => expect(draws).toBeGreaterThan(2), { timeout: 5000 });
  const created = workers.mock.calls.length;
  const drawsBefore = draws;

  for (const params of paramsList) {
    update({ params });
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  expect(workers.mock.calls.length).toBe(created);
  expect(draws).toBeGreaterThan(drawsBefore);
  expect(dark).toBe(0);
}

test("changing params keeps the same host and never draws a dark frame", async () => {
  await expectNoNewHostOrDarkFrame([
    { speed: 2, style: "thin" },
    { speed: 3, style: "thin" },
    { speed: 4, style: "thin" },
  ]);
});

test("changing a restart param keeps the same host and never draws a dark frame", async () => {
  await expectNoNewHostOrDarkFrame([
    { speed: 1, style: "heavy" },
    { speed: 1, style: "thin" },
  ]);
});

test("a paused preview reports paused once loaded, also after swapping the code", async () => {
  const onStatus = vi.fn();
  const { update } = renderPreview({ playback: "paused", onStatus });
  await vi.waitFor(() => expect(onStatus).toHaveBeenCalled(), { timeout: 5000 });
  update({ code: THROWING });
  await new Promise((resolve) => setTimeout(resolve, 1200));
  expect(onStatus.mock.calls.every(([status]) => status.state === "paused")).toBe(true);
});

test("without onGoToLine the line goes in the text", async () => {
  renderPreview({ code: THROWING });
  const alert = await screen.findByRole("alert", {}, { timeout: 5000 });
  expect(alert.textContent).toContain("line 3");
  expect(screen.queryByRole("button")).toBeNull();
});

test("a renderer failure becomes an overlay and does not throw", async () => {
  const originalGetContext = HTMLCanvasElement.prototype.getContext;
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (
    this: HTMLCanvasElement,
    type: string,
    ...rest: unknown[]
  ) {
    if (type === "webgl2") return null;
    return Reflect.apply(originalGetContext, this, [type, ...rest]);
  } as typeof HTMLCanvasElement.prototype.getContext);
  renderPreview();
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("WebGL2");
});

test("reports status no more than three times in 1.2 seconds, with the grid size", async () => {
  const onStatus = vi.fn();
  renderPreview({ onStatus });
  await vi.waitFor(
    () => expect(onStatus.mock.calls.some(([s]) => s.state === "running")).toBe(true),
    { timeout: 5000 },
  );
  const before = onStatus.mock.calls.length;
  await new Promise((resolve) => setTimeout(resolve, 1200));
  expect(onStatus.mock.calls.length - before).toBeLessThanOrEqual(3);
  expect(onStatus.mock.calls.length - before).toBeGreaterThanOrEqual(1);
  const last = onStatus.mock.calls.at(-1)?.[0];
  expect(last.cols).toBeGreaterThan(0);
  expect(last.rows).toBeGreaterThan(0);
  expect(last.fps).toBeGreaterThan(0);
});

const PAINT_SPRITE = `export function frame(ctx, state, grid) {
  for (let y = 0; y < ctx.rows; y++) {
    for (let x = 0; x < ctx.cols; x++) grid.sprite(ctx.sprites.paint, x, y);
  }
}`;

function solidSprite(bg: string): Sprite {
  const parsed = parseSprite("paint", {
    spriteVersion: 1,
    width: 1,
    height: 1,
    chars: [" "],
    fg: ["------"],
    bg: [bg],
  });
  if (!parsed.ok) throw new Error("test sprite should be valid");
  return parsed.value;
}

function watchCenterPixels(): number[][] {
  const seen: number[][] = [];
  const originalDraw = WebGL2RenderingContext.prototype.drawArrays;
  vi.spyOn(WebGL2RenderingContext.prototype, "drawArrays").mockImplementation(function (
    this: WebGL2RenderingContext,
    ...args: Parameters<WebGL2RenderingContext["drawArrays"]>
  ) {
    originalDraw.apply(this, args);
    seen.push(readCenterPixel(this.canvas as HTMLCanvasElement));
  });
  return seen;
}

test("hands the sprites to the wallpaper and restarts when they change", async () => {
  const seen = watchCenterPixels();
  const { update } = renderPreview({ code: PAINT_SPRITE, sprites: [solidSprite("ff0000")] });
  await vi.waitFor(() => expect(seen.some(([r = 0, g = 0]) => r > 200 && g < 50)).toBe(true), {
    timeout: 5000,
  });

  seen.length = 0;
  update({ sprites: [solidSprite("0000ff")] });
  await vi.waitFor(() => expect(seen.some(([r = 0, , b = 0]) => b > 200 && r < 50)).toBe(true), {
    timeout: 5000,
  });
});

function stubDevicePixelRatio(initial: number) {
  let ratio = initial;
  const listeners = new Map<() => void, () => void>();
  vi.spyOn(window, "devicePixelRatio", "get").mockImplementation(() => ratio);
  vi.spyOn(window, "matchMedia").mockImplementation(
    () =>
      ({
        addEventListener: (_type: string, listener: () => void) => {
          listeners.set(listener, () => {
            listeners.delete(listener);
            listener();
          });
        },
        removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
      }) as unknown as MediaQueryList,
  );
  return (next: number) => {
    ratio = next;
    for (const fire of [...listeners.values()]) fire();
  };
}

function withoutDevicePixelBoxes(): () => void {
  const descriptor = Object.getOwnPropertyDescriptor(
    ResizeObserverEntry.prototype,
    "devicePixelContentBoxSize",
  );
  if (!descriptor) throw new Error("expected device pixel boxes in this browser");
  Reflect.deleteProperty(ResizeObserverEntry.prototype, "devicePixelContentBoxSize");
  return () =>
    Object.defineProperty(ResizeObserverEntry.prototype, "devicePixelContentBoxSize", descriptor);
}

test("observes the canvas in device pixels when the browser can", () => {
  const observe = vi.spyOn(ResizeObserver.prototype, "observe");
  renderPreview();
  expect(observe).toHaveBeenCalledWith(expect.any(HTMLCanvasElement), {
    box: "device-pixel-content-box",
  });
});

async function settledPreview() {
  const rendererResize = vi.spyOn(GlyphRenderer.prototype, "resize");
  const hostResize = vi.spyOn(WallpaperHost.prototype, "resize");
  const onStatus = vi.fn();
  const view = renderPreview({ onStatus });
  const canvas = canvasOf(view.container);
  await vi.waitFor(
    () => expect(onStatus.mock.calls.some(([status]) => status.state === "running")).toBe(true),
    { timeout: 5000 },
  );
  const layoutBefore = rendererResize.mock.results.at(-1)?.value;
  rendererResize.mockClear();
  hostResize.mockClear();
  return { canvas, rendererResize, hostResize, layoutBefore };
}

const nextFrames = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );

test("without device pixel boxes each scale change resizes the renderer and the host once", async () => {
  const restore = withoutDevicePixelBoxes();
  try {
    const changeScale = stubDevicePixelRatio(1);
    const { canvas, rendererResize, hostResize, layoutBefore } = await settledPreview();
    expect(canvas.width).toBe(FRAME.width);

    changeScale(2);
    await vi.waitFor(() => expect(canvas.width).toBe(FRAME.width * 2));
    expect(canvas.height).toBe(FRAME.height * 2);
    expect(rendererResize).toHaveBeenCalledTimes(1);
    expect(hostResize).toHaveBeenCalledTimes(1);
    expect(rendererResize.mock.calls[0]?.[0].devicePixelRatio).toBe(2);
    const layoutAfter = rendererResize.mock.results[0]?.value;
    expect(layoutAfter.cellWidth).toBe(layoutBefore.cellWidth * 2);
    expect(layoutAfter.cellHeight).toBe(layoutBefore.cellHeight * 2);
    expect(layoutAfter.cols).toBe(layoutBefore.cols);

    changeScale(1.5);
    await vi.waitFor(() => expect(canvas.width).toBe(FRAME.width * 1.5));
    expect(rendererResize).toHaveBeenCalledTimes(2);
    expect(hostResize).toHaveBeenCalledTimes(2);
    expect(rendererResize.mock.calls[1]?.[0].devicePixelRatio).toBe(1.5);
  } finally {
    restore();
  }
});

test("a scale notification that changes nothing does not resize again", async () => {
  const restore = withoutDevicePixelBoxes();
  try {
    const changeScale = stubDevicePixelRatio(1);
    const { hostResize } = await settledPreview();
    changeScale(1);
    expect(hostResize).not.toHaveBeenCalled();
  } finally {
    restore();
  }
});

test("with device pixel boxes a scale change that keeps the pixel size resizes once", async () => {
  const changeScale = stubDevicePixelRatio(1);
  const { rendererResize, hostResize, layoutBefore } = await settledPreview();

  changeScale(2);
  await vi.waitFor(() => expect(hostResize).toHaveBeenCalledTimes(1));
  await nextFrames();
  expect(rendererResize).toHaveBeenCalledTimes(1);
  expect(hostResize).toHaveBeenCalledTimes(1);
  expect(rendererResize.mock.calls[0]?.[0].devicePixelRatio).toBe(2);
  const layoutAfter = rendererResize.mock.results[0]?.value;
  expect(layoutAfter.cellWidth / layoutBefore.cellWidth).toBeCloseTo(2, 1);
  expect(layoutAfter.cellHeight / layoutBefore.cellHeight).toBeCloseTo(2, 1);
});
