import type { Result } from "@oleh-wallpapers/engine";
import { z } from "zod";

export const CHANGED_EVENT = "wallpaper:changed";

export type StoppedReport = { id: string; message: string | null };

export type WallpaperBridge = {
  getActive(): Promise<unknown>;
  readActivePackage(): Promise<unknown>;
  onChanged(listener: () => void): Promise<() => void>;
  reportStopped(report: StoppedReport): Promise<void>;
};

const activeStateSchema = z
  .object({
    id: z.string().min(1),
    params: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])),
    updatedAt: z.number().int().nonnegative(),
  })
  .nullable();

export type ActiveState = NonNullable<z.infer<typeof activeStateSchema>>;

export function parseActiveState(value: unknown): Result<ActiveState | null, string> {
  const result = activeStateSchema.safeParse(value);
  return result.success
    ? { ok: true, value: result.data }
    : { ok: false, error: z.prettifyError(result.error) };
}

const isByte = (item: unknown): item is number =>
  typeof item === "number" && Number.isInteger(item) && item >= 0 && item <= 255;

export function parsePackageBytes(value: unknown): Uint8Array | null {
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  // With connect-src 'none' the IPC falls back to postMessage, which hands raw responses over as a JSON array of bytes: https://github.com/tauri-apps/tauri/blob/tauri-v2.13.1/crates/tauri/src/ipc/protocol.rs
  if (Array.isArray(value) && value.every(isByte)) return Uint8Array.from(value);
  return null;
}
