import { type ReactNode, useId } from "react";
import styles from "./params-panel.module.css";

export type ParamRowProps = {
  description?: string | undefined;
  restart: boolean;
  children: (describedBy: string | undefined) => ReactNode;
};

export function ParamRow({ description, restart, children }: ParamRowProps) {
  const descriptionId = useId();
  const restartId = useId();
  const describedBy =
    [description ? descriptionId : null, restart ? restartId : null].filter(Boolean).join(" ") ||
    undefined;

  return (
    <div data-part="param-row" className={styles.row}>
      {children(describedBy)}
      {description ? (
        <p id={descriptionId} className={styles.help}>
          {description}
        </p>
      ) : null}
      {restart ? (
        <p id={restartId} data-part="restart-mark" className={styles.restart}>
          Restarts the wallpaper when changed
        </p>
      ) : null}
    </div>
  );
}
