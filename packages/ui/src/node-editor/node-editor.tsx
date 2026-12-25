import { lazy, Suspense } from "react";
import styles from "./layout.module.css";
import type { NodeEditorProps } from "./props";

const EditorView = lazy(() =>
  import("./editor-view").then((module) => ({ default: module.EditorView })),
);

function Skeleton() {
  return (
    <div data-part="node-editor" data-state="loading" aria-busy="true" className={styles.root}>
      <div className={styles.stage}>
        <span className={styles.loading} role="status">
          Loading node editor…
        </span>
      </div>
      <div className={styles.lower}>
        <div className={styles.propertiesSkeleton} />
      </div>
    </div>
  );
}

export function NodeEditor(props: NodeEditorProps) {
  return (
    <Suspense fallback={<Skeleton />}>
      <EditorView {...props} />
    </Suspense>
  );
}
