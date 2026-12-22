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
    <div data-part="switch" className={styles.switch}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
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
    </div>
  );
}
