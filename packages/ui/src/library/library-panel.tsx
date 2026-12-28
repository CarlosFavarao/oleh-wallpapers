import { useEffect, useRef } from "react";
import { Button, Callout } from "../primitives";
import styles from "./library-panel.module.css";
import type { LibraryProps } from "./library-props";
import { Thumbnail } from "./thumbnail";
import { useLibrary } from "./use-library";

export type LibraryPanelProps = LibraryProps & { onClose: () => void };

function useFocusReturn() {
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    const opener = document.activeElement;
    panel.current?.focus();
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  return panel;
}

function focusIsLost(): boolean {
  return document.activeElement === null || document.activeElement === document.body;
}

export function LibraryPanel({
  store,
  revision,
  activeId,
  onOpen,
  onCreate,
  onImported,
  onChange,
  thumbnailUrlFor,
  onClose,
}: LibraryPanelProps) {
  const library = useLibrary(store, revision, onChange, { thumbnailUrlFor, onImported });
  const panel = useFocusReturn();
  const fileInput = useRef<HTMLInputElement>(null);
  const replaceButton = useRef<HTMLButtonElement>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const collisionShown = library.collision !== null;
  const removedId = library.removed?.id;

  useEffect(() => {
    if (collisionShown) replaceButton.current?.focus();
    else if (focusIsLost()) panel.current?.focus();
  }, [collisionShown, panel]);

  useEffect(() => {
    if (removedId) undoButton.current?.focus();
    else if (focusIsLost()) panel.current?.focus();
  }, [removedId, panel]);

  return (
    <section
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-label="Library"
      tabIndex={-1}
      data-part="library-panel"
      className={styles.panel}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) onClose();
      }}
    >
      <header className={styles.header}>
        <h2 className={styles.title}>Library</h2>
        <Button variant="primary" onClick={onCreate}>
          New wallpaper
        </Button>
        <Button disabled={collisionShown} onClick={() => fileInput.current?.click()}>
          Import <span translate="no">.oleh</span>
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept=".oleh"
          aria-label="Import .oleh file"
          tabIndex={-1}
          disabled={collisionShown}
          className={styles.fileInput}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void library.importFile(file);
          }}
        />
        <Button onClick={onClose}>Close</Button>
      </header>

      {library.notices.length > 0 ? (
        <div className={styles.notices}>
          {library.notices.map((notice) => (
            <Callout
              key={`${notice.title}|${notice.message}`}
              tone="danger"
              title={notice.title}
              message={notice.message}
              action={{ label: "Dismiss", onClick: library.dismissNotices }}
            />
          ))}
        </div>
      ) : null}

      {library.collision ? (
        <fieldset aria-label="Id collision" className={styles.bar}>
          <p className={styles.barText}>
            {library.collision.existing.pkg.manifest.name} already uses the id{" "}
            {library.collision.existing.pkg.manifest.id}.
          </p>
          <Button ref={replaceButton} onClick={() => void library.resolveCollision("replace")}>
            Replace
          </Button>
          <Button onClick={() => void library.resolveCollision("keep")}>Keep both</Button>
          <Button onClick={() => void library.resolveCollision("cancel")}>Cancel</Button>
        </fieldset>
      ) : null}

      {library.removed ? (
        <div role="status" className={styles.bar}>
          <p className={styles.barText}>Removed {library.removed.pkg.manifest.name}</p>
          <Button ref={undoButton} onClick={() => void library.undoRemove()}>
            Undo
          </Button>
        </div>
      ) : null}

      <ul className={styles.grid}>
        {library.entries.map((entry) => {
          const { name, author, version } = entry.pkg.manifest;
          return (
            <li key={entry.id}>
              <article
                data-part="library-card"
                data-active={entry.id === activeId}
                aria-label={name}
                aria-current={entry.id === activeId ? "true" : undefined}
                className={styles.card}
              >
                <div className={styles.cardBody}>
                  <Thumbnail entry={entry} size={72} urlFor={thumbnailUrlFor} />
                  <div className={styles.cardText}>
                    <h3 className={styles.name}>{name}</h3>
                    <p className={styles.meta}>
                      {author} ·&nbsp;
                      <span translate="no" className={styles.version}>
                        {version}
                      </span>
                    </p>
                    {entry.origin === "example" ? (
                      <span className={styles.tag}>Example</span>
                    ) : null}
                  </div>
                </div>
                <div className={styles.actions}>
                  <Button aria-label={`Open ${name}`} onClick={() => onOpen(entry)}>
                    Open
                  </Button>
                  <Button
                    aria-label={`Duplicate ${name}`}
                    onClick={() => void library.duplicate(entry)}
                  >
                    Duplicate
                  </Button>
                  <Button
                    aria-label={`Export ${name}`}
                    onClick={() => void library.exportEntry(entry)}
                  >
                    Export
                  </Button>
                  {entry.origin === "user" ? (
                    <Button
                      aria-label={`Remove ${name}`}
                      onClick={() => void library.remove(entry)}
                    >
                      Remove
                    </Button>
                  ) : null}
                </div>
              </article>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
