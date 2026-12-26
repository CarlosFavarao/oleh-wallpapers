import { useEffect, useRef } from "react";
import type { TemplateKind } from "../store/templates";
import { nextMenuIndex } from "./menu-keys";
import styles from "./new-menu.module.css";

export type NewMenuProps = {
  onChoose: (kind: TemplateKind) => void;
  onClose: () => void;
};

const CHOICES: readonly { kind: TemplateKind; label: string }[] = [
  { kind: "nodes", label: "Nodes" },
  { kind: "scene", label: "Scene" },
  { kind: "cell", label: "Cell mode" },
  { kind: "grid", label: "Grid mode" },
];

export function NewMenu({ onChoose, onClose }: NewMenuProps) {
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const opener = document.activeElement;
    menu.current?.querySelector("button")?.focus();
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !menu.current?.contains(event.target)) onClose();
    };
    document.addEventListener("pointerdown", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, [onClose]);

  return (
    <div
      ref={menu}
      role="menu"
      aria-label="New wallpaper"
      data-part="new-menu"
      className={styles.menu}
      onKeyDown={(event) => {
        if (event.key === "Escape" || event.key === "Tab") {
          if (event.key === "Escape") event.preventDefault();
          onClose();
          return;
        }
        const items = [...event.currentTarget.querySelectorAll<HTMLElement>("[role=menuitem]")];
        const focused = items.findIndex((item) => item === document.activeElement);
        const next = nextMenuIndex(event.key, focused, items.length);
        if (next === null) return;
        event.preventDefault();
        items[next]?.focus();
      }}
    >
      {CHOICES.map(({ kind, label }) => (
        <button
          key={kind}
          type="button"
          role="menuitem"
          className={styles.item}
          onClick={() => onChoose(kind)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
