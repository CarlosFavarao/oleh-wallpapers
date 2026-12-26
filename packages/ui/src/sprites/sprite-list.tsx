import type { Sprite } from "@oleh-wallpapers/engine";
import { useEffect, useId, useRef, useState } from "react";
import { Button, TextField } from "../primitives";
import { nameProblem, spriteReference } from "./sprite-rules";
import { SpriteThumbnail } from "./sprite-thumbnail";
import styles from "./sprites-panel.module.css";

const COPIED_MS = 1500;

type RowProps = {
  sprite: Sprite;
  others: ReadonlySet<string>;
  onRename: (name: string) => void;
  onDelete: () => void;
};

function SpriteRow({ sprite, others, onRename, onDelete }: RowProps) {
  const ids = useId();
  const form = useRef<HTMLFormElement>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const reference = spriteReference(sprite.name);
  const problem = renaming === null ? null : nameProblem(renaming, others);
  const errorId = `${ids}-error`;

  useEffect(() => () => clearTimeout(copyTimer.current), []);
  const editing = renaming !== null;
  useEffect(() => {
    if (editing) form.current?.querySelector("input")?.focus();
  }, [editing]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(reference);
    } catch {
      return;
    }
    setCopied(true);
    clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopied(false), COPIED_MS);
  };

  const cancelRename = () => {
    setRenaming(null);
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`[data-focus="rename:${sprite.name}"]`)?.focus(),
    );
  };

  return (
    <li data-part="sprite-row" data-sprite={sprite.name} className={styles.row}>
      <div className={styles.thumbFrame}>
        <SpriteThumbnail sprite={sprite} label={`Thumbnail of ${sprite.name}`} />
      </div>
      <div className={styles.rowBody}>
        {renaming === null ? (
          <p className={styles.name}>{sprite.name}</p>
        ) : (
          <form
            ref={form}
            className={styles.renameForm}
            onSubmit={(event) => {
              event.preventDefault();
              if (problem !== null) return;
              if (renaming === sprite.name) cancelRename();
              else onRename(renaming);
            }}
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              event.preventDefault();
              event.stopPropagation();
              cancelRename();
            }}
          >
            <TextField
              label={`New name for ${sprite.name}`}
              value={renaming}
              onChange={setRenaming}
              describedBy={problem ? errorId : undefined}
              aria-invalid={problem !== null}
              maxLength={64}
            />
            <p id={errorId} aria-live="polite" className={styles.error}>
              {problem}
            </p>
            <div className={styles.actions}>
              <Button type="submit" variant="primary" disabled={problem !== null}>
                Save
              </Button>
              <Button onClick={cancelRename}>Cancel</Button>
            </div>
          </form>
        )}
        <p className={styles.facts}>
          {sprite.width} × {sprite.height} cells
        </p>
        <div className={styles.reference}>
          <code translate="no" className={styles.code}>
            {reference}
          </code>
          <Button aria-label={`Copy ${reference}`} onClick={() => void copy()}>
            {copied ? "Copied" : "Copy"}
          </Button>
          <span aria-live="polite" className={styles.visuallyHidden}>
            {copied ? `Copied ${reference}` : ""}
          </span>
        </div>
        {renaming === null ? (
          <div className={styles.actions}>
            <Button
              data-focus={`rename:${sprite.name}`}
              aria-label={`Rename ${sprite.name}`}
              onClick={() => setRenaming(sprite.name)}
            >
              Rename
            </Button>
            <Button aria-label={`Delete ${sprite.name}`} onClick={onDelete}>
              Delete
            </Button>
          </div>
        ) : null}
      </div>
    </li>
  );
}

export type SpriteListProps = {
  sprites: readonly Sprite[];
  onRename: (from: string, to: string) => void;
  onDelete: (name: string) => void;
};

export function SpriteList({ sprites, onRename, onDelete }: SpriteListProps) {
  return (
    <ul aria-label="Sprites" className={styles.list}>
      {sprites.map((sprite) => (
        <SpriteRow
          key={sprite.name}
          sprite={sprite}
          others={new Set(sprites.filter((other) => other !== sprite).map((other) => other.name))}
          onRename={(name) => onRename(sprite.name, name)}
          onDelete={() => onDelete(sprite.name)}
        />
      ))}
    </ul>
  );
}
