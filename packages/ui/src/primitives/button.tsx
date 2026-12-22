import type { ComponentProps } from "react";
import styles from "./button.module.css";

export type ButtonProps = Omit<ComponentProps<"button">, "className"> & {
  variant?: "default" | "primary";
};

export function Button({ variant = "default", type = "button", ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      data-part="button"
      data-variant={variant}
      className={variant === "primary" ? `${styles.button} ${styles.primary}` : styles.button}
    />
  );
}
