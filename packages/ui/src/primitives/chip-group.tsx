import { useId } from "react";
import styles from "./chip-group.module.css";
import { moveSelection, tabbableValue } from "./roving";

export type ChipOption<T extends string> = { readonly value: T; readonly label: string };

export type ChipGroupProps<T extends string> = {
  label: string;
  options: readonly ChipOption<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  describedBy?: string | undefined;
};

export function ChipGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
  describedBy,
}: ChipGroupProps<T>) {
  const id = useId();
  const labelId = `${id}-label`;
  const chipId = (item: T) => `${id}-chip-${item}`;
  const values = options.map((option) => option.value);
  const tabbable = tabbableValue(values, value);

  return (
    <div data-part="chip-field" className={styles.field}>
      <span id={labelId} className={styles.label}>
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        aria-describedby={describedBy}
        data-part="chip-group"
        className={styles.group}
      >
        {options.map((option) => (
          // biome-ignore lint/a11y/useSemanticElements: ARIA radio group pattern with roving tabindex; the pill is a button with role="radio"
          <button
            key={option.value}
            type="button"
            role="radio"
            id={chipId(option.value)}
            aria-checked={option.value === value}
            tabIndex={option.value === tabbable ? 0 : -1}
            disabled={disabled}
            data-part="chip"
            className={styles.chip}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => moveSelection(event, values, value, "all", onChange, chipId)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
