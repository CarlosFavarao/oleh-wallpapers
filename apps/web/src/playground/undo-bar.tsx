import { Button } from "@oleh-wallpapers/ui";
import { useEffect, useId, useRef, useState } from "react";
import styles from "./undo-bar.module.css";

export const UNDO_BAR_MS = 6000;

export type UndoBarProps = {
  message: string;
  onUndo: () => void;
  onDismiss: (hadFocus: boolean) => void;
  durationMs?: number;
};

export function UndoBar({ message, onUndo, onDismiss, durationMs = UNDO_BAR_MS }: UndoBarProps) {
  const messageId = useId();
  const bar = useRef<HTMLDivElement>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;
  const held = hovered || focused;

  const dismissWithFocus = () =>
    dismiss.current(bar.current?.contains(document.activeElement) ?? false);
  const latestDismiss = useRef(dismissWithFocus);
  latestDismiss.current = dismissWithFocus;

  useEffect(() => undoButton.current?.focus(), []);

  useEffect(() => {
    if (held) return;
    const timer = setTimeout(() => latestDismiss.current(), durationMs);
    return () => clearTimeout(timer);
  }, [held, durationMs]);

  return (
    <div
      ref={bar}
      role="status"
      className={styles.bar}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        dismissWithFocus();
      }}
    >
      <p id={messageId} className={styles.text}>
        {message}
      </p>
      <Button ref={undoButton} onClick={onUndo} aria-describedby={messageId}>
        Undo
      </Button>
    </div>
  );
}
