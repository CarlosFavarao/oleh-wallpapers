import type { editor } from "monaco-editor/editor/editor.api.js";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { useTheme } from "../theme";
import styles from "./editor-surface.module.css";
import "./editor-lines.css";
import { loadMonaco, type MonacoRuntime } from "./load-monaco";
import { monacoTheme, monacoThemeId } from "./monaco-theme";

export type EditorMarker = { readonly line: number; readonly message: string };
export type RevealRequest = { readonly line: number; readonly nonce: number };

export type EditorHandle = {
  runtime: MonacoRuntime;
  editor: editor.IStandaloneCodeEditor;
  model: editor.ITextModel;
};

export type EditorSurfaceProps = {
  language: string;
  value: string;
  onChange: (value: string) => void;
  label: string;
  markers: readonly EditorMarker[];
  revealLine?: RevealRequest | undefined;
  onReady?: ((handle: EditorHandle | null) => void) | undefined;
};

const FONT_SIZE = 12.5;
const LINE_HEIGHT = 21;
const PLACEHOLDER_GUTTER = 51;

const layoutVariables: CSSProperties & Record<`--${string}`, string> = {
  "--editor-line-height": `${LINE_HEIGHT}px`,
  "--editor-gutter": `${PLACEHOLDER_GUTTER}px`,
};
const MARKERS_OWNER = "wallpaper-runtime";

export function EditorSurface({
  language,
  value,
  onChange,
  label,
  markers,
  revealLine,
  onReady,
}: EditorSurfaceProps) {
  const theme = useTheme();
  const hostRef = useRef<HTMLDivElement>(null);
  const [runtime, setRuntime] = useState<MonacoRuntime | null>(null);
  const [handle, setHandle] = useState<EditorHandle | null>(null);
  const latest = useRef({ value, onChange, onReady, theme, label });
  latest.current = { value, onChange, onReady, theme, label };

  useEffect(() => {
    let cancelled = false;
    loadMonaco().then(
      (loaded) => {
        if (!cancelled) setRuntime(loaded);
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!runtime || !host) return;
    const { monaco } = runtime;
    const initial = latest.current;
    monaco.editor.defineTheme(monacoThemeId(initial.theme), monacoTheme(initial.theme));
    const model = monaco.editor.createModel(initial.value, language);
    const instance = monaco.editor.create(host, {
      model,
      theme: monacoThemeId(initial.theme),
      ariaLabel: initial.label,
      fontFamily: initial.theme.fonts.mono,
      fontSize: FONT_SIZE,
      lineHeight: LINE_HEIGHT,
      automaticLayout: true,
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      fixedOverflowWidgets: true,
      padding: { top: 12, bottom: 12 },
      lineNumbersMinChars: 3,
      lineDecorationsWidth: 12,
      glyphMargin: false,
      renderLineHighlight: "none",
      overviewRulerLanes: 0,
      scrollbar: { useShadows: false },
      tabSize: 2,
      bracketPairColorization: { enabled: false },
    });
    const listener = model.onDidChangeContent(() => {
      latest.current.onChange(model.getValue());
    });
    const next: EditorHandle = { runtime, editor: instance, model };
    setHandle(next);
    latest.current.onReady?.(next);
    document.fonts?.ready.then(() => monaco.editor.remeasureFonts()).catch(() => undefined);
    return () => {
      listener.dispose();
      latest.current.onReady?.(null);
      setHandle(null);
      instance.dispose();
      model.dispose();
    };
  }, [runtime, language]);

  useEffect(() => {
    if (!handle) return;
    const { monaco } = handle.runtime;
    monaco.editor.defineTheme(monacoThemeId(theme), monacoTheme(theme));
    monaco.editor.setTheme(monacoThemeId(theme));
    handle.editor.updateOptions({ fontFamily: theme.fonts.mono });
    monaco.editor.remeasureFonts();
  }, [handle, theme]);

  useEffect(() => {
    handle?.editor.updateOptions({ ariaLabel: label });
  }, [handle, label]);

  useEffect(() => {
    if (!handle || handle.model.getValue() === value) return;
    handle.editor.pushUndoStop();
    handle.model.pushEditOperations(
      [],
      [{ range: handle.model.getFullModelRange(), text: value }],
      () => null,
    );
    handle.editor.pushUndoStop();
  }, [handle, value]);

  useEffect(() => {
    if (!handle) return;
    const { monaco } = handle.runtime;
    const { model } = handle;
    const lastLine = model.getLineCount();
    const lines = markers.map((marker) => ({
      line: Math.min(Math.max(marker.line, 1), lastLine),
      message: marker.message,
    }));
    monaco.editor.setModelMarkers(
      model,
      MARKERS_OWNER,
      lines.map(({ line, message }) => ({
        severity: monaco.MarkerSeverity.Error,
        message,
        startLineNumber: line,
        startColumn: 1,
        endLineNumber: line,
        endColumn: model.getLineMaxColumn(line),
      })),
    );
    const decorations = handle.editor.createDecorationsCollection(
      lines.map(({ line }) => ({
        range: new monaco.Range(line, 1, line, 1),
        options: { isWholeLine: true, className: "oleh-error-line" },
      })),
    );
    return () => {
      decorations.clear();
      monaco.editor.setModelMarkers(model, MARKERS_OWNER, []);
    };
  }, [handle, markers]);

  const nonce = revealLine?.nonce;
  const line = revealLine?.line;
  useEffect(() => {
    if (!handle || nonce === undefined || line === undefined) return;
    const target = Math.min(Math.max(line, 1), handle.model.getLineCount());
    handle.editor.revealLineInCenter(target);
    handle.editor.setPosition({ lineNumber: target, column: 1 });
    handle.editor.focus();
  }, [handle, nonce, line]);

  return (
    <div
      data-part="code-editor"
      data-language={language}
      className={styles.root}
      style={layoutVariables}
    >
      <div ref={hostRef} className={styles.host} />
      {handle ? null : (
        <pre data-part="code-editor-placeholder" className={styles.placeholder}>
          {value}
        </pre>
      )}
    </div>
  );
}
