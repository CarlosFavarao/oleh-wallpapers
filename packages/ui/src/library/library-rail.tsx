import type { LibraryProps } from "./library-props";
import styles from "./library-rail.module.css";
import { Thumbnail } from "./thumbnail";
import { useLibrary } from "./use-library";

export type LibraryRailProps = LibraryProps & { onShowAll: () => void };

export function LibraryRail({
  store,
  revision,
  activeId,
  onOpen,
  onCreate,
  onChange,
  onShowAll,
}: LibraryRailProps) {
  const { entries, notices } = useLibrary(store, revision, onChange);
  const problem = notices[0];

  return (
    <nav aria-label="Library" data-part="library-rail" className={styles.rail}>
      <p aria-hidden="true" className={styles.mark}>
        O
      </p>
      {problem ? (
        <div role="alert" title={problem.message} className={styles.alert}>
          <span className={styles.visuallyHidden}>
            {problem.title}. {problem.message}
          </span>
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
              <Thumbnail entry={entry} size={44} />
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        data-part="library-create"
        aria-label="New wallpaper"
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
