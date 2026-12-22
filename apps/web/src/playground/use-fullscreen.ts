import { useCallback, useEffect, useRef, useState } from "react";
import { isFullscreenShortcut } from "./fullscreen-key";

export type FullscreenMode = "inline" | "native" | "window";

export type Fullscreen = {
  mode: FullscreenMode;
  stageRef: React.RefObject<HTMLDivElement | null>;
  toggle: () => void;
  exit: () => void;
};

export function useFullscreen(shortcutEnabled: boolean): Fullscreen {
  const stageRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<FullscreenMode>("inline");
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const enter = useCallback(async () => {
    const stage = stageRef.current;
    if (!stage) return;
    try {
      await stage.requestFullscreen();
    } catch {
      setMode("window");
    }
  }, []);

  const exit = useCallback(() => {
    if (modeRef.current === "native") void document.exitFullscreen().catch(() => undefined);
    setMode((current) => (current === "window" ? "inline" : current));
  }, []);

  const toggle = useCallback(() => {
    if (modeRef.current === "inline") void enter();
    else exit();
  }, [enter, exit]);

  useEffect(() => {
    const onChange = () => {
      const active =
        document.fullscreenElement !== null && document.fullscreenElement === stageRef.current;
      setMode((current) => (active ? "native" : current === "native" ? "inline" : current));
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    if (mode !== "window") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMode("inline");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mode]);

  useEffect(() => {
    if (!shortcutEnabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof HTMLElement ? event.target : null;
      const press = {
        key: event.key,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        altKey: event.altKey,
        repeat: event.repeat,
        target: target && {
          tagName: target.tagName,
          isContentEditable: target.isContentEditable,
          isTextbox: target.closest('[role="textbox"]') !== null,
        },
      };
      if (event.defaultPrevented || !isFullscreenShortcut(press)) return;
      event.preventDefault();
      toggle();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [shortcutEnabled, toggle]);

  return { mode, stageRef, toggle, exit };
}
