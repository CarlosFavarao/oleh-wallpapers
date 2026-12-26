import type { Sprite } from "@oleh-wallpapers/engine";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "../primitives";
import { type DecodeImage, decodePng } from "./decode-png";
import { type ImportedImage, SpriteImport } from "./sprite-import";
import { SpriteList } from "./sprite-list";
import { suggestSpriteName } from "./sprite-rules";
import styles from "./sprites-panel.module.css";

export type SpritesPanelProps = {
  sprites: readonly Sprite[];
  onChange: (sprites: readonly Sprite[]) => void;
  otherBytes?: number;
  decodeImage?: DecodeImage;
};

type Removed = { sprite: Sprite; index: number };
type FocusRequest = { target: string; nonce: number };

export function SpritesPanel({
  sprites,
  onChange,
  otherBytes = 0,
  decodeImage = decodePng,
}: SpritesPanelProps) {
  const ids = useId();
  const titleId = `${ids}-title`;
  const importErrorId = `${ids}-import-error`;
  const root = useRef<HTMLElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [imported, setImported] = useState<ImportedImage | null>(null);
  const [importCount, setImportCount] = useState(0);
  const [importError, setImportError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [removed, setRemoved] = useState<Removed | null>(null);
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);

  useEffect(() => {
    if (!focusRequest) return;
    root.current
      ?.querySelector<HTMLElement>(`[data-focus="${CSS.escape(focusRequest.target)}"]`)
      ?.focus();
  }, [focusRequest]);

  const focusOn = (target: string) =>
    setFocusRequest((last) => ({ target, nonce: (last?.nonce ?? 0) + 1 }));

  const readFile = async (file: File) => {
    setReading(true);
    setImportError(null);
    const decoded = await decodeImage(file);
    setReading(false);
    if (!decoded.ok) {
      setImported(null);
      setImportError(decoded.message);
      return;
    }
    setImportCount((count) => count + 1);
    setImported({
      fileName: file.name,
      image: decoded.image,
      suggestedName: suggestSpriteName(file.name, new Set(sprites.map((sprite) => sprite.name))),
    });
  };

  const confirm = (sprite: Sprite) => {
    setImported(null);
    setRemoved(null);
    onChange([...sprites, sprite]);
    focusOn(`rename:${sprite.name}`);
  };

  const cancel = () => {
    setImported(null);
    focusOn("import");
  };

  const rename = (from: string, to: string) => {
    setRemoved(null);
    onChange(sprites.map((sprite) => (sprite.name === from ? { ...sprite, name: to } : sprite)));
    focusOn(`rename:${to}`);
  };

  const remove = (name: string) => {
    const index = sprites.findIndex((sprite) => sprite.name === name);
    const sprite = sprites[index];
    if (!sprite) return;
    setRemoved({ sprite, index });
    onChange(sprites.filter((other) => other !== sprite));
    focusOn("undo");
  };

  const undoRemove = () => {
    if (!removed) return;
    const next = [...sprites];
    next.splice(removed.index, 0, removed.sprite);
    onChange(next);
    setRemoved(null);
    focusOn(`rename:${removed.sprite.name}`);
  };

  return (
    <section
      ref={root}
      aria-labelledby={titleId}
      data-part="sprites-panel"
      className={styles.panel}
    >
      <div className={styles.header}>
        <h2 id={titleId} className={styles.title}>
          Sprites
        </h2>
        <Button
          data-focus="import"
          disabled={reading}
          aria-describedby={importError ? importErrorId : undefined}
          onClick={() => fileInput.current?.click()}
        >
          Import PNG
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept="image/png"
          hidden
          aria-label="PNG file"
          onChange={(event) => {
            const input = event.currentTarget;
            const [file] = input.files ?? [];
            input.value = "";
            if (file) void readFile(file);
          }}
        />
      </div>
      {importError ? (
        <p id={importErrorId} role="alert" className={styles.error}>
          {importError}
        </p>
      ) : null}
      {imported ? (
        <SpriteImport
          key={importCount}
          imported={imported}
          existing={sprites}
          otherBytes={otherBytes}
          onConfirm={confirm}
          onCancel={cancel}
        />
      ) : null}
      {removed ? (
        <div role="status" className={styles.undo}>
          <p className={styles.undoText}>Deleted {removed.sprite.name}.</p>
          <Button data-focus="undo" onClick={undoRemove}>
            Undo
          </Button>
        </div>
      ) : null}
      {sprites.length > 0 ? (
        <SpriteList sprites={sprites} onRename={rename} onDelete={remove} />
      ) : imported ? null : (
        <p className={styles.empty}>
          No sprites yet. Import a PNG, then draw it with ctx.sprites in your code.
        </p>
      )}
    </section>
  );
}
