import { useCallback, useEffect, useRef, useState } from "react";
import type { EditorHandle } from "./editor-surface";
import { isPlainTab, isToggleShortcut, type TabMode, toggledMode } from "./tab-escape";

const POINTER_FOCUS_WINDOW_MS = 300;
const INPUT_SELECTOR = ".native-edit-context, textarea.inputarea";

export const isMacPlatform = () =>
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

export function useTabEscape(handle: EditorHandle | null, describedBy: string) {
  const [mode, setMode] = useState<TabMode>("unfocused");
  const modeRef = useRef<TabMode>("unfocused");
  const pointerAt = useRef(Number.NEGATIVE_INFINITY);

  const move = useCallback((next: TabMode) => {
    modeRef.current = next;
    setMode(next);
  }, []);

  useEffect(() => {
    if (!handle) return;
    const { editor } = handle;
    const mac = isMacPlatform();
    const describe = () =>
      editor
        .getDomNode()
        ?.querySelector(INPUT_SELECTOR)
        ?.setAttribute("aria-describedby", describedBy);
    const enter = () => {
      describe();
      const byPointer = performance.now() - pointerAt.current < POINTER_FOCUS_WINDOW_MS;
      move(byPointer ? "pointer" : "leaves");
    };
    describe();
    const subscriptions = [
      editor.onDidFocusEditorText(enter),
      editor.onDidBlurEditorText(() => {
        move("unfocused");
      }),
      editor.onKeyDown((event) => {
        const press = event.browserEvent;
        if (isToggleShortcut(press, mac)) {
          event.preventDefault();
          event.stopPropagation();
          move(toggledMode(modeRef.current));
        } else if (isPlainTab(press)) {
          if (modeRef.current === "leaves") event.stopPropagation();
        }
      }),
      handle.model.onDidChangeContent(() => {
        if (modeRef.current === "leaves") move("indents");
      }),
    ];
    if (editor.hasTextFocus()) enter();
    return () => {
      for (const subscription of subscriptions) subscription.dispose();
      move("unfocused");
    };
  }, [handle, describedBy, move]);

  const markPointer = useCallback(() => {
    pointerAt.current = performance.now();
    if (modeRef.current !== "unfocused") move("pointer");
  }, [move]);

  return { mode, markPointer };
}
