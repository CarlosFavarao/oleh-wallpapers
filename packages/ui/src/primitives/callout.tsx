import { Button } from "./button";
import styles from "./callout.module.css";

export type CalloutProps = {
  tone: "danger";
  title: string;
  message: string;
  action?: { label: string; onClick: () => void };
};

export function Callout({ tone, title, message, action }: CalloutProps) {
  return (
    <div role="alert" data-part="callout" data-tone={tone} className={styles.callout}>
      <p className={styles.title}>{title}</p>
      <p className={styles.message}>{message}</p>
      {action ? <Button onClick={action.onClick}>{action.label}</Button> : null}
    </div>
  );
}
