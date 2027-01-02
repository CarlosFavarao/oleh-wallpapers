import {
  type Manifest,
  type ParamValue,
  readPackage,
  resolveParams,
  type WallpaperPackage,
} from "@oleh-wallpapers/engine";
import { parseActiveState, parsePackageBytes, type WallpaperBridge } from "./bridge";

export type Shown =
  | { kind: "blank" }
  | {
      kind: "running";
      id: string;
      updatedAt: number;
      pkg: WallpaperPackage;
      params: Record<string, ParamValue>;
    };

export type Log = (...data: unknown[]) => void;

export const BLANK: Shown = { kind: "blank" };

function sameEffectiveParams(
  manifest: Manifest,
  before: Record<string, ParamValue>,
  after: Record<string, ParamValue>,
): boolean {
  const resolvedBefore = resolveParams(manifest, before);
  const resolvedAfter = resolveParams(manifest, after);
  return Object.keys(resolvedBefore).every((key) =>
    Object.is(resolvedBefore[key], resolvedAfter[key]),
  );
}

async function nextShown(current: Shown, bridge: WallpaperBridge, log: Log): Promise<Shown> {
  const active = parseActiveState(await bridge.getActive());
  if (!active.ok) {
    log("[wallpaper] ignoring an unreadable active wallpaper:", active.error);
    return BLANK;
  }
  if (active.value === null) return BLANK;
  const { id, updatedAt, params } = active.value;
  if (current.kind === "running" && current.id === id && current.updatedAt === updatedAt) {
    return sameEffectiveParams(current.pkg.manifest, current.params, params)
      ? current
      : { ...current, params };
  }
  const bytes = parsePackageBytes(await bridge.readActivePackage());
  if (bytes === null) {
    log("[wallpaper] the active package did not arrive as bytes");
    return BLANK;
  }
  const pkg = readPackage(bytes);
  if (!pkg.ok) {
    log(`[wallpaper] the active wallpaper ${id} is not a valid package:`, pkg.error);
    return BLANK;
  }
  return { kind: "running", id, updatedAt, pkg: pkg.value, params };
}

export function startActiveSync(
  bridge: WallpaperBridge,
  onShown: (shown: Shown) => void,
  log: Log = console.error,
): () => void {
  let shown = BLANK;
  let disposed = false;
  let syncing = false;
  let pending = false;
  let stopListening: (() => void) | null = null;

  const sync = async () => {
    if (syncing) {
      pending = true;
      return;
    }
    syncing = true;
    do {
      pending = false;
      const next = await nextShown(shown, bridge, log).catch((error: unknown) => {
        log("[wallpaper] could not load the active wallpaper:", error);
        return BLANK;
      });
      if (disposed) return;
      if (next !== shown) {
        shown = next;
        onShown(next);
      }
    } while (pending);
    syncing = false;
  };

  bridge
    .onChanged(() => void sync())
    .then(
      (unlisten) => {
        if (disposed) {
          unlisten();
          return;
        }
        stopListening = unlisten;
        void sync();
      },
      (error: unknown) => {
        log("[wallpaper] could not listen for wallpaper changes:", error);
        void sync();
      },
    );

  return () => {
    disposed = true;
    stopListening?.();
  };
}
