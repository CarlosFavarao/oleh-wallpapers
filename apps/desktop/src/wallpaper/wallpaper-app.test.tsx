import { parseManifest, writePackage } from "@oleh-wallpapers/engine";
import type { PreviewProps } from "@oleh-wallpapers/ui/preview";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, assert, beforeEach, expect, type Mock, test, vi } from "vitest";
import type { Log } from "./active-sync";
import type { ActiveState, StoppedReport, WallpaperBridge } from "./bridge";
import { WallpaperApp } from "./wallpaper-app";

const preview = vi.hoisted(() => ({
  loads: 0,
  props: null as PreviewProps | null,
}));

vi.mock("@oleh-wallpapers/ui/preview", () => ({
  Preview: (props: PreviewProps) => {
    const loaded = preview.props;
    if (loaded?.manifest !== props.manifest || loaded.code !== props.code) preview.loads += 1;
    preview.props = props;
    return <canvas role="img" aria-label={props.manifest.name} />;
  },
}));

const RAIN = "0b9f3c1e-4d2a-4e8b-9c7d-1a2b3c4d5e6f";
const FIRE = "1c8e2d0f-5e3b-4f9c-8d6e-2b3c4d5e6f70";

function packageBytes(name: string): number[] {
  const manifest = parseManifest({
    apiVersion: 1,
    id: name.toLowerCase(),
    name,
    version: "1.0.0",
    author: "Me",
    params: { speed: { type: "number", label: "Speed", min: 0, max: 10, default: 1 } },
  });
  assert(manifest.ok);
  const bytes = writePackage({ manifest: manifest.value, code: "export const main = () => ' ';" });
  assert(bytes.ok);
  return Array.from(bytes.value);
}

class FakeBridge implements WallpaperBridge {
  active: unknown = null;
  packages = new Map<string, unknown>();
  listeners = new Set<() => void>();
  reads = 0;
  stopped: StoppedReport[] = [];

  getActive = async () => this.active;

  readActivePackage = async () => {
    this.reads += 1;
    const active = this.active as ActiveState;
    return this.packages.get(active.id);
  };

  onChanged = async (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  reportStopped = async (report: StoppedReport) => {
    this.stopped.push(report);
  };

  change(active: unknown) {
    this.active = active;
    for (const listener of this.listeners) listener();
  }
}

let bridge: FakeBridge;
let log: Mock<Log>;

beforeEach(() => {
  preview.loads = 0;
  preview.props = null;
  bridge = new FakeBridge();
  bridge.packages.set(RAIN, packageBytes("Rain"));
  bridge.packages.set(FIRE, packageBytes("Fire"));
  log = vi.fn<Log>();
});

afterEach(cleanup);

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function start(active: unknown) {
  bridge.active = active;
  const view = render(<WallpaperApp bridge={bridge} log={log} />);
  await settle();
  return view;
}

async function change(active: unknown) {
  await act(async () => bridge.change(active));
  await settle();
}

test("stays black when no wallpaper is active", async () => {
  const { container } = await start(null);
  expect(container.innerHTML).toBe("");
  expect(bridge.reads).toBe(0);
  expect(log).not.toHaveBeenCalled();
});

test("runs the active wallpaper full screen without the error overlay", async () => {
  await start({ id: RAIN, params: { speed: 3 }, updatedAt: 1 });
  expect(screen.getByRole("img", { name: "Rain" })).toBeTruthy();
  expect(preview.props?.params).toEqual({ speed: 3 });
  expect(preview.props?.playback).toBe("playing");
  expect(preview.props?.errorOverlay).toBe("hidden");
});

test("reloads when another wallpaper becomes active", async () => {
  await start({ id: RAIN, params: {}, updatedAt: 1 });
  await change({ id: FIRE, params: {}, updatedAt: 1 });
  expect(screen.getByRole("img", { name: "Fire" })).toBeTruthy();
  expect(preview.loads).toBe(2);
  expect(bridge.reads).toBe(2);
});

test("reloads when the active package is rewritten", async () => {
  await start({ id: RAIN, params: {}, updatedAt: 1 });
  await change({ id: RAIN, params: {}, updatedAt: 2 });
  expect(preview.loads).toBe(2);
  expect(bridge.reads).toBe(2);
});

test("applies new params without reloading", async () => {
  await start({ id: RAIN, params: { speed: 3 }, updatedAt: 1 });
  await change({ id: RAIN, params: { speed: 7 }, updatedAt: 1 });
  expect(preview.props?.params).toEqual({ speed: 7 });
  expect(preview.loads).toBe(1);
  expect(bridge.reads).toBe(1);
});

test("ignores params the manifest does not use", async () => {
  await start({ id: RAIN, params: { speed: 3 }, updatedAt: 1 });
  const before = preview.props?.params;
  await change({ id: RAIN, params: { speed: 3, unknown: true }, updatedAt: 1 });
  expect(preview.props?.params).toBe(before);
});

test("goes black and logs when the active package is invalid", async () => {
  bridge.packages.set(FIRE, [110, 111, 116]);
  await start({ id: RAIN, params: {}, updatedAt: 1 });
  await change({ id: FIRE, params: {}, updatedAt: 1 });
  expect(screen.queryByRole("img")).toBeNull();
  expect(log).toHaveBeenCalledWith(
    expect.stringContaining(`${FIRE} is not a valid package`),
    expect.anything(),
  );
});

test("runs a package that arrives as an ArrayBuffer", async () => {
  bridge.packages.set(RAIN, Uint8Array.from(packageBytes("Rain")).buffer);
  await start({ id: RAIN, params: {}, updatedAt: 1 });
  expect(screen.getByRole("img", { name: "Rain" })).toBeTruthy();
});

test("goes black and logs when the package is not bytes", async () => {
  for (const notBytes of ["PK", [80, 300], [80, 1.5], { 0: 80 }]) {
    bridge.packages.set(RAIN, notBytes);
    log.mockClear();
    const view = await start({ id: RAIN, params: {}, updatedAt: 1 });
    expect(screen.queryByRole("img")).toBeNull();
    expect(log).toHaveBeenCalledWith("[wallpaper] the active package did not arrive as bytes");
    view.unmount();
  }
});

test("goes black and logs when the active state is unreadable", async () => {
  await start({ id: RAIN, params: { deep: { x: 1 } }, updatedAt: 1 });
  expect(screen.queryByRole("img")).toBeNull();
  expect(bridge.reads).toBe(0);
  expect(log).toHaveBeenCalledWith(
    expect.stringContaining("unreadable active wallpaper"),
    expect.anything(),
  );
});

test("goes black and logs when the backend refuses", async () => {
  bridge.readActivePackage = () => Promise.reject(new Error("no active wallpaper"));
  await start({ id: RAIN, params: {}, updatedAt: 1 });
  expect(screen.queryByRole("img")).toBeNull();
  expect(log).toHaveBeenCalledWith(
    expect.stringContaining("could not load"),
    new Error("no active wallpaper"),
  );
});

test("goes black when the active wallpaper is cleared", async () => {
  await start({ id: RAIN, params: {}, updatedAt: 1 });
  await change(null);
  expect(screen.queryByRole("img")).toBeNull();
});

test("settles on the last change when several arrive while loading", async () => {
  await start(null);
  await act(async () => {
    bridge.change({ id: RAIN, params: {}, updatedAt: 1 });
    bridge.change({ id: FIRE, params: { speed: 2 }, updatedAt: 1 });
  });
  await settle();
  expect(screen.getByRole("img", { name: "Fire" })).toBeTruthy();
  expect(preview.props?.params).toEqual({ speed: 2 });
});

test("reports wallpaper:stopped once when the host stops", async () => {
  await start({ id: RAIN, params: {}, updatedAt: 1 });
  const props = preview.props;
  assert(props?.onProblem && props.onStatus);
  const stopped = { state: "stopped", cols: 80, rows: 24, fps: 0 } as const;
  act(() => {
    props.onProblem?.({ message: "boom. Fix the error to start it again.", line: 3 });
    props.onStatus?.({ ...stopped, state: "running" });
    props.onStatus?.(stopped);
    props.onStatus?.(stopped);
  });
  await settle();
  expect(bridge.stopped).toEqual([{ id: RAIN, message: "boom. Fix the error to start it again." }]);
  expect(log).toHaveBeenCalledWith(
    `[wallpaper] ${RAIN}:`,
    "boom. Fix the error to start it again.",
  );
});

test("stops listening when the page goes away", async () => {
  const view = await start(null);
  expect(bridge.listeners.size).toBe(1);
  view.unmount();
  expect(bridge.listeners.size).toBe(0);
});
