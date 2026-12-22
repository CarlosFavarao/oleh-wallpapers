import { Callout } from "@oleh-wallpapers/ui";
import styles from "./notice-list.module.css";

export type PlaygroundNotice = {
  readonly key: string;
  readonly title: string;
  readonly message: string;
  readonly onDismiss?: () => void;
};

export function NoticeList({ notices }: { notices: readonly PlaygroundNotice[] }) {
  if (notices.length === 0) return null;
  return (
    <div className={styles.list}>
      {notices.map(({ key, title, message, onDismiss }) => (
        <Callout
          key={key}
          tone="danger"
          title={title}
          message={message}
          {...(onDismiss ? { action: { label: "Dismiss", onClick: onDismiss } } : {})}
        />
      ))}
    </div>
  );
}
