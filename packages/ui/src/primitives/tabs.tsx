import { type ReactNode, useId } from "react";
import { moveSelection, tabbableValue } from "./roving";
import styles from "./tabs.module.css";

export type TabItem<T extends string> = {
  readonly value: T;
  readonly label: string;
  readonly panel: ReactNode;
};

export type TabsProps<T extends string> = {
  label: string;
  items: readonly TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
};

export function Tabs<T extends string>({ label, items, value, onChange }: TabsProps<T>) {
  const id = useId();
  const tabId = (item: T) => `${id}-tab-${item}`;
  const panelId = (item: T) => `${id}-panel-${item}`;
  const values = items.map((item) => item.value);
  const tabbable = tabbableValue(values, value);

  return (
    <div data-part="tabs" className={styles.tabs}>
      <div role="tablist" aria-label={label} className={styles.list}>
        {items.map((item) => (
          <button
            key={item.value}
            type="button"
            role="tab"
            id={tabId(item.value)}
            aria-selected={item.value === value}
            aria-controls={panelId(item.value)}
            tabIndex={item.value === tabbable ? 0 : -1}
            data-part="tab"
            className={styles.tab}
            onClick={() => onChange(item.value)}
            onKeyDown={(event) =>
              moveSelection(event, values, value, "horizontal", onChange, tabId)
            }
          >
            {item.label}
          </button>
        ))}
      </div>
      {items.map((item) => (
        <div
          key={item.value}
          role="tabpanel"
          id={panelId(item.value)}
          aria-labelledby={tabId(item.value)}
          hidden={item.value !== value}
          data-part="tabpanel"
          className={styles.panel}
        >
          {item.panel}
        </div>
      ))}
    </div>
  );
}
