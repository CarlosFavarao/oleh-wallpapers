import { useId } from "react";
import styles from "./switch.module.css";

export type SwitchProps = {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  describedBy?: string | undefined;
};

export function Switch({ label, checked, onChange, disabled, describedBy }: SwitchProps) {
  const id = useId();

  return (
    <label htmlFor={id} data-part="switch" className={styles.switch}>
      <span className={styles.label}>{label}</span>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        aria-describedby={describedBy}
        className={styles.button}
        onClick={() => onChange(!checked)}
      >
        <span data-part="switch-track" className={styles.track}>
          <span data-part="switch-thumb" className={styles.thumb} />
        </span>
      </button>
    </label>
  );
}
