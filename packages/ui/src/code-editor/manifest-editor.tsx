import type { ManifestError } from "@oleh-wallpapers/engine";
import { useCallback, useMemo, useRef } from "react";
import { EditorSurface } from "./editor-surface";
import { lineOfError } from "./locate-error-line";
import styles from "./manifest-editor.module.css";
import { useSettledValue } from "./use-settled-value";
import { type ManifestParse, validateManifestText } from "./validate-manifest-text";

export type ManifestEditorProps = {
  value: string;
  onChange: (text: string, parsed: ManifestParse) => void;
  label: string;
};

const NO_ERRORS: readonly ManifestError[] = [];
const ANNOUNCE_AFTER_PAUSE_MS = 800;

function describeError(error: ManifestError): string {
  return error.path ? `${error.path}: ${error.message}` : error.message;
}

export function ManifestEditor({ value, onChange, label }: ManifestEditorProps) {
  const lastParse = useRef<{ text: string; parsed: ManifestParse } | null>(null);
  const parse = useCallback((text: string): ManifestParse => {
    if (lastParse.current?.text === text) return lastParse.current.parsed;
    const parsed = validateManifestText(text);
    lastParse.current = { text, parsed };
    return parsed;
  }, []);

  const errors = useMemo(() => {
    const parsed = parse(value);
    return parsed.ok ? NO_ERRORS : parsed.error;
  }, [value, parse]);

  const markers = useMemo(
    () =>
      errors.flatMap((error) => {
        const line = lineOfError(value, error);
        const message = describeError(error);
        return line === null ? [] : [{ line, message }];
      }),
    [errors, value],
  );

  const announced = useSettledValue(errors, ANNOUNCE_AFTER_PAUSE_MS);

  return (
    <div data-part="manifest-editor" className={styles.root}>
      <div className={styles.editor}>
        <EditorSurface
          language="json"
          value={value}
          onChange={(text) => onChange(text, parse(text))}
          label={label}
          markers={markers}
        />
      </div>
      <ul data-part="manifest-errors" aria-label="Manifest errors" className={styles.errors}>
        {errors.map((error) => (
          <li key={`${error.path}:${error.message}`}>
            {error.path ? <code className={styles.path}>{error.path}</code> : null}
            <span className={styles.message}>{error.message}</span>
          </li>
        ))}
      </ul>
      <p role="status" data-part="manifest-announcer" className={styles.announcer}>
        {announced.map(describeError).join(". ")}
      </p>
    </div>
  );
}
