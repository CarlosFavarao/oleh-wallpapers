import { Callout } from "@oleh-wallpapers/ui";
import { type Boot, bootStudio, Studio } from "@oleh-wallpapers/ui/studio";
import { useEffect, useState } from "react";
import styles from "./app.module.css";
import { createIndexedDbLibraryStore } from "./store/indexeddb-library-store";

type BootState = { status: "loading" } | { status: "ready"; boot: Boot } | { status: "failed" };

export function App() {
  const [state, setState] = useState<BootState>({ status: "loading" });

  useEffect(() => {
    let live = true;
    bootStudio(createIndexedDbLibraryStore).then(
      (boot) => {
        if (live) setState({ status: "ready", boot });
      },
      () => {
        if (live) setState({ status: "failed" });
      },
    );
    return () => {
      live = false;
    };
  }, []);

  if (state.status === "ready") return <Studio boot={state.boot} />;
  if (state.status === "loading") return null;
  return (
    <main className={styles.failed}>
      <h1 className={styles.title}>Oleh Wallpapers</h1>
      <Callout
        tone="danger"
        title="The playground could not start"
        message="The bundled examples failed to load. Reload the page, and if it keeps happening, clear this site's storage in your browser settings."
        action={{ label: "Reload", onClick: () => window.location.reload() }}
      />
    </main>
  );
}
