import { useId, useState } from "react";
import type { LibraryProps } from "./library-props";
import styles from "./library-rail.module.css";
import { Thumbnail } from "./thumbnail";
import { useLibrary } from "./use-library";

export type LibraryRailProps = LibraryProps & { onShowAll: () => void; menuOpen: boolean };

export function LibraryRail({
  store,
  revision,
  activeId,
  onOpen,
  onCreate,
  onChange,
  thumbnailUrlFor,
  onShowAll,
  menuOpen,
}: LibraryRailProps) {
  const { entries, notices } = useLibrary(store, revision, onChange, {
    thumbnailUrlFor,
  });
  const problem = notices[0];
  const detailsId = useId();
  const [detailsOpen, setDetailsOpen] = useState(false);

  return (
    <nav aria-label="Library" data-part="library-rail" className={styles.rail}>
      <p aria-hidden="true" className={styles.mark}>
        O
      </p>
      {problem ? (
        <div className={styles.problem}>
          <div role="alert" className={styles.visuallyHidden}>
            {problem.title}. {problem.message}
          </div>
          <button
            type="button"
            data-part="library-problem"
            aria-label={problem.title}
            aria-expanded={detailsOpen}
            aria-controls={detailsOpen ? detailsId : undefined}
            className={styles.alert}
            onClick={() => setDetailsOpen((open) => !open)}
            onKeyDown={(event) => {
              if (event.key === "Escape" && detailsOpen) {
                event.stopPropagation();
                setDetailsOpen(false);
              }
            }}
          />
          {detailsOpen ? (
            <p id={detailsId} className={styles.details}>
              {problem.message}
            </p>
          ) : null}
        </div>
      ) : null}
      <ul className={styles.list}>
        {entries.map((entry) => (
          <li key={entry.id} className={styles.item}>
            <button
              type="button"
              data-part="library-thumb"
              aria-label={entry.pkg.manifest.name}
              aria-current={entry.id === activeId}
              title={entry.pkg.manifest.name}
              className={styles.thumb}
              onClick={() => onOpen(entry)}
            >
              <Thumbnail entry={entry} size={44} urlFor={thumbnailUrlFor} />
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        data-part="library-create"
        aria-label="New wallpaper"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        title="New wallpaper"
        className={styles.create}
        onClick={onCreate}
      >
        +
      </button>
      <button
        type="button"
        data-part="library-show-all"
        aria-label="All wallpapers"
        title="All wallpapers"
        className={styles.showAll}
        onClick={onShowAll}
      >
        All
      </button>
    </nav>
  );
}
