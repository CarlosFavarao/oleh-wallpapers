import type { FullscreenMode } from "./use-fullscreen";

export function leftFullscreen(previous: FullscreenMode, next: FullscreenMode): boolean {
  return previous !== "inline" && next === "inline";
}
