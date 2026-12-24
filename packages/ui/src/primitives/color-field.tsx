import { useId } from "react";
import type { Hex } from "../theme";
import styles from "./color-field.module.css";

function isHex(value: string): value is Hex {
  return /^#[0-9a-f]{6}$/i.test(value);
}

export type ColorFieldProps = {
  label: string;
  value: Hex;
  onChange: (value: Hex) => void;
  disabled?: boolean;
  describedBy?: string | undefined;
};

export function ColorField({ label, value, onChange, disabled, describedBy }: ColorFieldProps) {
  const id = useId();

  return (
    <div data-part="color-field" className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <span translate="no" className={styles.value}>
        {value}
      </span>
      <input
        id={id}
        type="color"
        value={value}
        disabled={disabled}
        aria-describedby={describedBy}
        className={styles.swatch}
        onChange={(event) => {
          const next = event.currentTarget.value;
          if (isHex(next)) onChange(next);
        }}
      />
    </div>
  );
}
