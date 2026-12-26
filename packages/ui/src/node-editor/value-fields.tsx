import type { GradientStop } from "@oleh-wallpapers/engine";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { Button, ColorField, TextField } from "../primitives";
import type { Hex } from "../theme";

export function toHex(value: string): Hex {
  const text = value.toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(text)) return text as Hex;
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(text);
  if (short) return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`;
  return "#000000";
}

export type NumberFieldProps = {
  readonly label: string;
  readonly value: number | undefined;
  readonly placeholder?: string;
  readonly step?: number | "any";
  readonly integer?: boolean;
  readonly min?: number;
  readonly max?: number;
  readonly onChange: (value: number | undefined) => void;
};

function show(value: number | undefined): string {
  return value === undefined ? "" : String(value);
}

function blockDecimalKeys(event: KeyboardEvent<HTMLInputElement>) {
  if (/^[.,eE+]$/.test(event.key)) event.preventDefault();
}

export function NumberField({
  label,
  value,
  placeholder,
  step = "any",
  integer = false,
  min,
  max,
  onChange,
}: NumberFieldProps) {
  const [draft, setDraft] = useState(show(value));
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) setDraft(show(value));
  }, [value, editing]);

  return (
    <TextField
      label={label}
      type="number"
      step={step}
      {...(min === undefined ? {} : { min })}
      {...(max === undefined ? {} : { max })}
      placeholder={placeholder}
      value={draft}
      {...(integer ? { onKeyDown: blockDecimalKeys } : {})}
      onFocus={() => setEditing(true)}
      onBlur={() => setEditing(false)}
      onChange={(text) => {
        if (integer && !/^-?\d*$/.test(text)) return;
        setDraft(text);
        if (text.trim() === "") return onChange(undefined);
        const parsed = Number(text);
        if (Number.isFinite(parsed)) onChange(parsed);
      }}
    />
  );
}

export type SelectFieldProps = {
  readonly label: string;
  readonly value: string;
  readonly options: readonly { readonly value: string; readonly label: string }[];
  readonly onChange: (value: string) => void;
};

export function SelectField({ label, value, options, onChange }: SelectFieldProps) {
  const id = useId();
  return (
    <div data-part="select-field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(event.currentTarget.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export type TextAreaFieldProps = {
  readonly label: string;
  readonly value: string;
  readonly rows: number;
  readonly singleLine: boolean;
  readonly onChange: (value: string) => void;
};

export function TextAreaField({ label, value, rows, singleLine, onChange }: TextAreaFieldProps) {
  const id = useId();
  return (
    <div data-part="text-area-field">
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        rows={rows}
        value={value}
        spellCheck={false}
        autoComplete="off"
        wrap={singleLine ? "off" : "soft"}
        onChange={(event) => {
          const text = event.currentTarget.value;
          onChange(singleLine ? text.replace(/[\r\n]+/g, "") : text);
        }}
      />
    </div>
  );
}

export type StopsFieldProps = {
  readonly stops: readonly GradientStop[];
  readonly onChange: (stops: readonly GradientStop[]) => void;
};

const MIN_STOPS = 2;
const MAX_STOPS = 8;

export function StopsField({ stops, onChange }: StopsFieldProps) {
  const replace = (index: number, patch: Partial<GradientStop>) =>
    onChange(stops.map((stop, at) => (at === index ? { ...stop, ...patch } : stop)));
  const last = stops.at(-1);
  const container = useRef<HTMLDivElement>(null);
  const afterRemoval = useRef<number | null>(null);
  const rows = stops.map((stop, index) => ({ stop, index, key: `stop-${index}` }));

  useEffect(() => {
    const index = afterRemoval.current;
    if (index === null) return;
    afterRemoval.current = null;
    const removers = container.current?.querySelectorAll<HTMLButtonElement>(
      '[data-part="stop-row"] button:not(:disabled)',
    );
    const next = removers?.[Math.min(index, (removers?.length ?? 1) - 1)];
    (next ?? container.current?.querySelector<HTMLButtonElement>(":scope > button"))?.focus({
      preventScroll: true,
    });
  });

  return (
    <div ref={container} data-part="stops-field">
      <ul>
        {rows.map(({ stop, index, key }) => (
          <li key={key} data-part="stop-row">
            <NumberField
              label={`Stop ${index + 1} position`}
              value={stop.at}
              onChange={(at) => at !== undefined && replace(index, { at })}
            />
            <ColorField
              label={`Stop ${index + 1} color`}
              value={toHex(stop.color)}
              onChange={(color) => replace(index, { color })}
            />
            <Button
              aria-label={`Remove stop ${index + 1}`}
              disabled={stops.length <= MIN_STOPS}
              onClick={() => {
                afterRemoval.current = index;
                onChange(stops.filter((_, at) => at !== index));
              }}
            >
              Remove
            </Button>
          </li>
        ))}
      </ul>
      <Button
        disabled={stops.length >= MAX_STOPS}
        onClick={() => onChange([...stops, { at: 1, color: last?.color ?? "#ffffff" }])}
      >
        Add stop
      </Button>
    </div>
  );
}
