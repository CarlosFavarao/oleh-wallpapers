import { type InputHTMLAttributes, useId } from "react";
import styles from "./text-field.module.css";

export type TextFieldProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "aria-describedby" | "className" | "id" | "onChange" | "value"
> & {
  label: string;
  describedBy?: string | undefined;
  value: string;
  onChange: (value: string) => void;
};

export function TextField({
  label,
  value,
  onChange,
  describedBy,
  type = "text",
  ...rest
}: TextFieldProps) {
  const id = useId();

  return (
    <div data-part="text-field" className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <input
        autoComplete="off"
        spellCheck={false}
        {...rest}
        id={id}
        type={type}
        aria-describedby={describedBy}
        value={value}
        className={styles.input}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
    </div>
  );
}
