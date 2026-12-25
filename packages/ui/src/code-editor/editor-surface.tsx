import type { editor } from "monaco-editor/editor/editor.api.js";
import { type CSSProperties, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useTheme } from "../theme";
import styles from "./editor-surface.module.css";
import "./editor-lines.css";
import { loadMonaco, type MonacoRuntime } from "./load-monaco";
import { monacoTheme, monacoThemeId } from "./monaco-theme";
import { type PendingKey, replayKeys } from "./pending-keys";
import { type ClientPoint, StaticCode, type StaticCodeHandle } from "./static-code";
import { tabHint } from "./tab-escape";
import { isMacPlatform, useTabEscape } from "./use-tab-escape";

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
  readOnly?: boolean;
  onReady?: ((handle: EditorHandle | null) => void) | undefined;
};

const FONT_SIZE = 12.5;
const LINE_HEIGHT = 21;
const PADDING = 12;
const LINE_DECORATIONS_WIDTH = 12;
const FOLDING_WIDTH = 16;

const layoutVariables: CSSProperties & Record<`--${string}`, string> = {
  "--editor-line-height": `${LINE_HEIGHT}px`,
  "--editor-padding": `${PADDING}px`,
  "--editor-decorations": `${LINE_DECORATIONS_WIDTH + FOLDING_WIDTH}px`,
};
const MARKERS_OWNER = "wallpaper-runtime";

function afterNextPaint(callback: () => void): () => void {
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(callback);
  });
  return () => cancelAnimationFrame(frame);
}

export function EditorSurface({
  language,
  value,
  onChange,
  label,
  markers,
  revealLine,
  readOnly = false,
  onReady,
}: EditorSurfaceProps) {
  const theme = useTheme();
  const hostRef = useRef<HTMLDivElement>(null);
  const staticRef = useRef<StaticCodeHandle>(null);
  const pointer = useRef<ClientPoint | null>(null);
  const staticScrolled = useRef(false);
  const pendingKeys = useRef<PendingKey[]>([]);
  const focusOnShow = useRef(false);
  const [intent, setIntent] = useState(false);
  const [runtime, setRuntime] = useState<MonacoRuntime | null>(null);
  const [handle, setHandle] = useState<EditorHandle | null>(null);
  const [painted, setPainted] = useState<EditorHandle | null>(null);
  const latest = useRef({ value, onChange, onReady, theme, label, readOnly });
  latest.current = { value, onChange, onReady, theme, label, readOnly };
  const needed = intent || markers.length > 0 || revealLine !== undefined;
  const monacoShown = painted !== null && painted === handle;
  const hintId = useId();
  const tabEscape = useTabEscape(handle, hintId);
  const hintShown = tabEscape.mode === "leaves";

  useEffect(() => {
    if (!needed) return;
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
  }, [needed]);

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
      readOnly: initial.readOnly,
      fontFamily: initial.theme.fonts.mono,
      fontSize: FONT_SIZE,
      lineHeight: LINE_HEIGHT,
      automaticLayout: true,
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      fixedOverflowWidgets: true,
      padding: { top: PADDING, bottom: PADDING },
      lineNumbersMinChars: 3,
      lineDecorationsWidth: LINE_DECORATIONS_WIDTH,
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
    const placeholder = staticRef.current;
    if (placeholder) {
      instance.setScrollPosition(placeholder.scrollPosition(), monaco.editor.ScrollType.Immediate);
    }
    staticScrolled.current = false;
    const next: EditorHandle = { runtime, editor: instance, model };
    setHandle(next);
    latest.current.onReady?.(next);
    document.fonts?.ready.then(() => monaco.editor.remeasureFonts()).catch(() => undefined);
    return () => {
      listener.dispose();
      latest.current.onReady?.(null);
      setHandle(null);
      setPainted(null);
      instance.dispose();
      model.dispose();
    };
  }, [runtime, language]);

  useEffect(() => {
    if (!handle) return;
    let cancel = () => {};
    const finish = () => {
      const placeholder = staticRef.current;
      if (placeholder && staticScrolled.current) {
        staticScrolled.current = false;
        handle.editor.setScrollPosition(
          placeholder.scrollPosition(),
          handle.runtime.monaco.editor.ScrollType.Immediate,
        );
        cancel = afterNextPaint(finish);
        return;
      }
      focusOnShow.current = placeholder?.hasFocus() ?? false;
      setPainted(handle);
    };
    cancel = afterNextPaint(finish);
    return () => cancel();
  }, [handle]);

  useLayoutEffect(() => {
    if (!painted) return;
    const point = pointer.current;
    pointer.current = null;
    if (point) {
      tabEscape.markPointer();
      const target = painted.editor.getTargetAtClientPoint(point.x, point.y);
      if (target?.position) painted.editor.setPosition(target.position);
    }
    if (focusOnShow.current) painted.editor.focus();
    focusOnShow.current = false;
    replayKeys(painted.editor, pendingKeys.current.splice(0));
  }, [painted, tabEscape.markPointer]);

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
    handle?.editor.updateOptions({ readOnly });
  }, [handle, readOnly]);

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
    pointer.current = null;
    staticScrolled.current = false;
    const target = Math.min(Math.max(line, 1), handle.model.getLineCount());
    handle.editor.revealLineInCenter(target);
    handle.editor.setPosition({ lineNumber: target, column: 1 });
    handle.editor.focus();
  }, [handle, nonce, line]);

  return (
    <div
      data-part="code-editor"
      data-language={language}
      data-editor={monacoShown ? "monaco" : "static"}
      className={styles.root}
      style={layoutVariables}
      onPointerEnter={() => setIntent(true)}
      onPointerDownCapture={tabEscape.markPointer}
    >
      <div ref={hostRef} className={styles.host} />
      <p id={hintId} data-part="code-editor-hint" data-visible={hintShown} className={styles.hint}>
        {tabHint(tabEscape.mode, isMacPlatform())}
      </p>
      {monacoShown ? null : (
        <StaticCode
          ref={staticRef}
          language={language}
          value={value}
          label={label}
          theme={theme}
          onFocus={() => setIntent(true)}
          onPointerDown={(point) => {
            pointer.current = point;
            setIntent(true);
          }}
          onScroll={() => {
            staticScrolled.current = true;
          }}
          onKey={(key) => {
            pendingKeys.current.push(key);
            setIntent(true);
          }}
        />
      )}
    </div>
  );
}
