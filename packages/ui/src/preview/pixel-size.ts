export type PixelSize = {
  readonly width: number;
  readonly height: number;
  readonly devicePixelRatio: number;
};

const supportsDevicePixelBox = (): boolean =>
  typeof ResizeObserverEntry !== "undefined" &&
  "devicePixelContentBoxSize" in ResizeObserverEntry.prototype;

export function measurePixelSize(element: HTMLElement): PixelSize {
  const devicePixelRatio = window.devicePixelRatio;
  return {
    width: Math.round(element.clientWidth * devicePixelRatio),
    height: Math.round(element.clientHeight * devicePixelRatio),
    devicePixelRatio,
  };
}

export function watchPixelSize(
  element: HTMLElement,
  initial: PixelSize,
  onChange: (size: PixelSize) => void,
): () => void {
  let last = initial;
  let cssWidth = element.clientWidth;
  let cssHeight = element.clientHeight;

  const emit = (size: PixelSize) => {
    if (
      size.width === last.width &&
      size.height === last.height &&
      size.devicePixelRatio === last.devicePixelRatio
    ) {
      return;
    }
    last = size;
    onChange(size);
  };

  const observer = new ResizeObserver(([entry]) => {
    if (!entry) return;
    const devicePixelRatio = window.devicePixelRatio;
    cssWidth = entry.contentRect.width;
    cssHeight = entry.contentRect.height;
    const box = entry.devicePixelContentBoxSize?.[0];
    emit({
      width: Math.round(box ? box.inlineSize : cssWidth * devicePixelRatio),
      height: Math.round(box ? box.blockSize : cssHeight * devicePixelRatio),
      devicePixelRatio,
    });
  });

  const deviceBox = supportsDevicePixelBox();
  const observeOptions: ResizeObserverOptions = deviceBox
    ? { box: "device-pixel-content-box" }
    : {};
  observer.observe(element, observeOptions);

  let query: MediaQueryList | null = null;
  const onScaleChange = () => {
    if (deviceBox) {
      observer.unobserve(element);
      observer.observe(element, observeOptions);
    } else {
      const devicePixelRatio = window.devicePixelRatio;
      emit({
        width: Math.round(cssWidth * devicePixelRatio),
        height: Math.round(cssHeight * devicePixelRatio),
        devicePixelRatio,
      });
    }
    listen();
  };
  const listen = () => {
    query?.removeEventListener("change", onScaleChange);
    query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    query.addEventListener("change", onScaleChange, { once: true });
  };
  listen();

  return () => {
    observer.disconnect();
    query?.removeEventListener("change", onScaleChange);
  };
}
