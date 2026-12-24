import { type CSSProperties, forwardRef, useImperativeHandle, useMemo, useRef } from "react";
import { CODE_TOKENS, type CodeToken, type Theme } from "../theme";
import { highlight, splitLines } from "./highlight";
import { activeGuideAtFirstLine, indentation } from "./indent-guides";
import { type PendingKey, pendingKeyOf } from "./pending-keys";
import styles from "./static-code.module.css";

export type ClientPoint = { readonly x: number; readonly y: number };
export type ScrollPosition = { readonly scrollTop: number; readonly scrollLeft: number };

export type StaticCodeHandle = {
  hasFocus(): boolean;
  scrollPosition(): ScrollPosition;
};

export type StaticCodeProps = {
  language: string;
  value: string;
  label: string;
  theme: Theme;
  onFocus: () => void;
  onPointerDown: (point: ClientPoint) => void;
  onScroll: () => void;
  onKey: (key: PendingKey) => void;
};

type Variables = CSSProperties & Record<`--${string}`, string>;

type Row = {
  readonly number: number;
  readonly guides: readonly { level: number; active: boolean }[];
  readonly spans: readonly { start: number; text: string; kind: CodeToken }[];
};

type Sheet = { readonly tabSize: number; readonly rows: readonly Row[] };

const MIN_GUTTER_DIGITS = 3;

function sheetOf(language: string, value: string): Sheet {
  const lines = splitLines(value);
  const { tabSize, guides } = indentation(lines);
  const active = activeGuideAtFirstLine(guides);
  const rows = highlight(language, lines).map((line, index) => {
    let start = 0;
    const spans = line.map((span) => {
      const positioned = { ...span, start };
      start += span.text.length;
      return positioned;
    });
    const levels = Array.from({ length: guides[index] ?? 0 }, (_, offset) => {
      const level = offset + 1;
      const inRange = active !== null && index >= active.fromRow && index <= active.toRow;
      return { level, active: inRange && level === active.level };
    });
    return { number: index + 1, guides: levels, spans };
  });
  return { tabSize, rows };
}

function codeColors(theme: Theme): Record<`--${string}`, string> {
  return Object.fromEntries(CODE_TOKENS.map((token) => [`--code-${token}`, theme.code[token]]));
}

export const StaticCode = forwardRef<StaticCodeHandle, StaticCodeProps>(function StaticCode(
  { language, value, label, theme, onFocus, onPointerDown, onScroll, onKey },
  ref,
) {
  const lines = useRef<HTMLDivElement>(null);
  const columns = useRef<HTMLDivElement>(null);
  useImperativeHandle(
    ref,
    () => ({
      hasFocus: () => lines.current?.contains(document.activeElement) ?? false,
      scrollPosition: () => ({
        scrollTop: lines.current?.scrollTop ?? 0,
        scrollLeft: columns.current?.scrollLeft ?? 0,
      }),
    }),
    [],
  );
  const { tabSize, rows } = useMemo(() => sheetOf(language, value), [language, value]);
  const digits = Math.max(MIN_GUTTER_DIGITS, String(rows.length).length);
  const style = useMemo<Variables>(
    () => ({
      ...codeColors(theme),
      "--editor-digits": String(digits),
      "--editor-tab-size": String(tabSize),
    }),
    [theme, digits, tabSize],
  );

  return (
    // biome-ignore lint/a11y/useSemanticElements: a read-only stand-in for the editor's own textbox until it loads
    <div
      ref={lines}
      role="textbox"
      aria-readonly="true"
      aria-multiline="true"
      aria-label={label}
      tabIndex={0}
      data-part="code-editor-static"
      className={styles.lines}
      style={style}
      onFocus={onFocus}
      onPointerDown={(event) => onPointerDown({ x: event.clientX, y: event.clientY })}
      onScroll={onScroll}
      onKeyDown={(event) => {
        const key = pendingKeyOf(event.nativeEvent);
        if (!key) return;
        event.preventDefault();
        onKey(key);
      }}
    >
      <div className={styles.gutter} aria-hidden="true">
        {rows.map((row) => (
          <div key={row.number} className={row.number === 1 ? styles.active : undefined}>
            {row.number}
          </div>
        ))}
      </div>
      <div ref={columns} tabIndex={-1} className={styles.columns} onScroll={onScroll}>
        <div className={styles.guides} aria-hidden="true">
          {rows.map((row) => (
            <div key={row.number} className={styles.guideRow}>
              {row.guides.map((guide) => (
                <span
                  key={guide.level}
                  className={guide.active ? styles.activeGuide : styles.guide}
                />
              ))}
            </div>
          ))}
        </div>
        <pre data-part="code-editor-placeholder" className={styles.code}>
          {rows.map((row) => (
            <span key={row.number}>
              {row.number > 1 ? "\n" : null}
              {row.spans.map((span) => (
                <span key={span.start} className={styles[span.kind]}>
                  {span.text}
                </span>
              ))}
            </span>
          ))}
        </pre>
      </div>
    </div>
  );
});
