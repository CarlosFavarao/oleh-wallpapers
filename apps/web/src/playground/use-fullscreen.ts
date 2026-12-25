import { useCallback, useEffect, useRef, useState } from "react";
import { leftFullscreen } from "./fullscreen-focus";
import { isFullscreenShortcut } from "./fullscreen-key";
import { wrapTarget } from "./tab-cycle";

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export type FullscreenMode = "inline" | "native" | "window";

export type Fullscreen = {
  mode: FullscreenMode;
  stageRef: React.RefObject<HTMLDivElement | null>;
  toggle: () => void;
  exit: (options?: { restoreFocus: boolean }) => void;
};

export function useFullscreen(
  shortcutEnabled: boolean,
  returnTo: React.RefObject<HTMLElement | null>,
): Fullscreen {
  const stageRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<FullscreenMode>("inline");
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const opener = useRef<HTMLElement | null>(null);

  const enter = useCallback(async () => {
    const stage = stageRef.current;
    if (!stage) return;
    const active = document.activeElement;
    opener.current = active instanceof HTMLElement && active !== document.body ? active : null;
    try {
      await stage.requestFullscreen();
    } catch {
      setMode("window");
    }
  }, []);

  const exit = useCallback((options?: { restoreFocus: boolean }) => {
    if (options?.restoreFocus === false) opener.current = null;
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

  const previousMode = useRef(mode);
  useEffect(() => {
    const previous = previousMode.current;
    previousMode.current = mode;
    if (mode === "inline") {
      if (!leftFullscreen(previous, mode)) return;
      const target = opener.current ?? returnTo.current;
      opener.current = null;
      if (target?.isConnected) target.focus();
    } else {
      stageRef.current?.focus();
    }
  }, [mode, returnTo]);

  useEffect(() => {
    if (mode === "inline") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const stage = stageRef.current;
      if (!stage) return;
      const items = [...stage.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const target = wrapTarget(items, document.activeElement, event.shiftKey);
      if (target) {
        event.preventDefault();
        target.focus();
      } else if (items.length === 0) {
        event.preventDefault();
        stage.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mode]);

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
          isTextbox: target.closest('[role="textbox"], [data-part="node-editor"]') !== null,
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
