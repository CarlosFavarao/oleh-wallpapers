import {
  imageToSprite,
  parseSprite,
  type RgbaImage,
  type Sprite,
  type SpriteFile,
} from "@oleh-wallpapers/engine";
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import { Button, ChipGroup, Slider, TextField } from "../primitives";
import {
  formatBytes,
  limitProblem,
  nameProblem,
  spriteFileBytes,
  spritesBytes,
} from "./sprite-rules";
import { SpriteThumbnail } from "./sprite-thumbnail";
import styles from "./sprites-panel.module.css";

export type ImportedImage = { fileName: string; image: RgbaImage; suggestedName: string };

type Mode = "blocks" | "ascii";

const MODES = [
  { value: "blocks", label: "Half blocks" },
  { value: "ascii", label: "ASCII" },
] as const;
const MIN_COLUMNS = 4;
const MAX_COLUMNS = 400;
const DEFAULT_COLUMNS = 48;

type Conversion =
  | { ok: true; file: SpriteFile; preview: Sprite; columns: number; columnsReduced: boolean }
  | { ok: false; message: string };

function convert(image: RgbaImage, columns: number, mode: Mode): Conversion {
  const converted = imageToSprite(image, { columns, mode });
  if (!converted.ok) {
    return { ok: false, message: converted.error.map((error) => error.message).join(". ") };
  }
  const preview = parseSprite("preview", converted.value.file);
  if (!preview.ok) return { ok: false, message: "The converted sprite is not valid." };
  const { file, columns: fitted, columnsReduced } = converted.value;
  return { ok: true, file, preview: preview.value, columns: fitted, columnsReduced };
}

export type SpriteImportProps = {
  imported: ImportedImage;
  existing: readonly Sprite[];
  otherBytes: number;
  onConfirm: (sprite: Sprite) => void;
  onCancel: () => void;
};

export function SpriteImport({
  imported,
  existing,
  otherBytes,
  onConfirm,
  onCancel,
}: SpriteImportProps) {
  const ids = useId();
  const form = useRef<HTMLFormElement>(null);
  const [mode, setMode] = useState<Mode>("blocks");
  const [columns, setColumns] = useState(DEFAULT_COLUMNS);
  const [name, setName] = useState(imported.suggestedName);
  const deferredColumns = useDeferredValue(columns);
  const conversion = useMemo(
    () => convert(imported.image, deferredColumns, mode),
    [imported.image, deferredColumns, mode],
  );
  const taken = useMemo(() => new Set(existing.map((sprite) => sprite.name)), [existing]);

  const existingBytes = useMemo(() => spritesBytes(existing), [existing]);
  const candidateBytes = useMemo(
    () => (conversion.ok ? spriteFileBytes(conversion.file) : 0),
    [conversion],
  );

  useEffect(() => form.current?.querySelector<HTMLInputElement>('input[type="text"]')?.focus(), []);

  const nameError = nameProblem(name, taken);
  const limitError = conversion.ok
    ? limitProblem({ count: existing.length, existingBytes, candidateBytes, otherBytes })
    : null;
  const nameErrorId = `${ids}-name-error`;
  const limitErrorId = `${ids}-limit-error`;
  const canAdd = conversion.ok && nameError === null && limitError === null;

  const confirm = () => {
    if (!conversion.ok || !canAdd) return;
    const parsed = parseSprite(name, conversion.file);
    if (parsed.ok) onConfirm(parsed.value);
  };

  return (
    <form
      ref={form}
      aria-label={`Import ${imported.fileName}`}
      data-part="sprite-import"
      className={styles.import}
      onSubmit={(event) => {
        event.preventDefault();
        confirm();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        event.preventDefault();
        event.stopPropagation();
        onCancel();
      }}
    >
      <div className={styles.importPreview}>
        {conversion.ok ? (
          <div className={styles.thumbFrame}>
            <SpriteThumbnail sprite={conversion.preview} label="Converted sprite preview" />
          </div>
        ) : null}
        <div className={styles.importFacts}>
          {conversion.ok ? (
            <>
              <p role="status" data-part="sprite-size" className={styles.facts}>
                {conversion.columns} × {conversion.preview.height} cells ·{" "}
                {formatBytes(candidateBytes)}
              </p>
              {conversion.columnsReduced ? (
                <p className={styles.note}>
                  Reduced to {conversion.columns} columns to stay within 200 rows.
                </p>
              ) : null}
            </>
          ) : (
            <p role="alert" className={styles.error}>
              {conversion.message}
            </p>
          )}
        </div>
      </div>
      <ChipGroup label="Mode" options={MODES} value={mode} onChange={setMode} />
      <Slider
        label="Columns"
        value={columns}
        min={MIN_COLUMNS}
        max={MAX_COLUMNS}
        step={1}
        onChange={setColumns}
      />
      <TextField
        label="Name"
        value={name}
        onChange={setName}
        describedBy={nameError ? nameErrorId : undefined}
        aria-invalid={nameError !== null}
        maxLength={64}
      />
      <p id={nameErrorId} aria-live="polite" className={styles.error}>
        {nameError}
      </p>
      {limitError ? (
        <p id={limitErrorId} role="alert" className={styles.error}>
          {limitError}
        </p>
      ) : null}
      <div className={styles.actions}>
        <Button
          type="submit"
          variant="primary"
          disabled={!canAdd}
          aria-describedby={limitError ? limitErrorId : undefined}
        >
          Add sprite
        </Button>
        <Button onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}
