import {
  Button,
  type EditorMarker,
  LibraryPanel,
  LibraryRail,
  type LibraryStoreError,
} from "@oleh-wallpapers/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Boot } from "./boot";
import { exportDraft } from "./export-draft";
import { Gallery } from "./gallery";
import { COMPACT_QUERY, useMediaQuery } from "./media-query";
import { NewMenu } from "./new-menu";
import type { PlaygroundNotice } from "./notice-list";
import styles from "./playground.module.css";
import { usePreviewSource } from "./preview-source";
import { type EditorTab, SidePanel } from "./side-panel";
import { createStatusStore } from "./status-store";
import { usePlayground } from "./use-playground";

type Reveal = { line: number; nonce: number };
type RuntimeMarker = { line: number; code: string; session: number };
type ExportFailureNotice = { session: number; notice: PlaygroundNotice };

function storeErrorNotice(error: LibraryStoreError, onDismiss: () => void): PlaygroundNotice {
  return { key: "store", title: "Could not save", message: error.message, onDismiss };
}

export function Playground({ boot }: { boot: Boot }) {
  const playground = usePlayground(boot);
  const { state } = playground;
  const { draft } = state;
  const { manifest } = draft;
  const preview = usePreviewSource(draft, state.session);
  const statusStore = useMemo(createStatusStore, []);
  const compact = useMediaQuery(COMPACT_QUERY);

  const [playback, setPlayback] = useState<"playing" | "paused">("playing");
  const [tab, setTab] = useState<EditorTab>("code");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reveal, setReveal] = useState<Reveal | undefined>(undefined);
  const [runtimeMarker, setRuntimeMarker] = useState<RuntimeMarker | null>(null);
  const [exportFailure, setExportFailure] = useState<ExportFailureNotice | null>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    document.title = `${manifest.name} · Oleh Wallpapers`;
  }, [manifest.name]);

  useEffect(() => {
    if (!compact && drawerOpen) setDrawerOpen(false);
  }, [compact, drawerOpen]);

  const markers = useMemo<readonly EditorMarker[]>(
    () =>
      runtimeMarker?.session === state.session && runtimeMarker.code === draft.code
        ? [{ line: runtimeMarker.line, message: "The wallpaper failed on this line" }]
        : [],
    [runtimeMarker, draft.code, state.session],
  );

  const goToLine = (line: number) => {
    setTab("code");
    setDrawerOpen(true);
    setRuntimeMarker({ line, code: draft.code, session: state.session });
    requestAnimationFrame(() =>
      requestAnimationFrame(() => setReveal((last) => ({ line, nonce: (last?.nonce ?? 0) + 1 }))),
    );
  };

  const focusEditor = useCallback(() => {
    setTab("code");
    setDrawerOpen(true);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const input = panel.current?.querySelector<HTMLElement>(
          '[data-part="code-editor"] textarea',
        );
        (input ?? panel.current)?.focus();
      }),
    );
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      if (window.location.hash !== "#editor") return;
      history.replaceState(null, "", window.location.pathname + window.location.search);
      focusEditor();
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [focusEditor]);

  const closeDrawer = () => {
    setDrawerOpen(false);
    editButton.current?.focus();
  };

  const notices: PlaygroundNotice[] = [];
  if (!boot.persistent) {
    notices.push({
      key: "memory",
      title: "Nothing will be saved",
      message:
        "This browser blocks site storage, so your changes only last until you close the page. Export a wallpaper to keep it.",
    });
  }
  if (playground.storeError) {
    notices.push(storeErrorNotice(playground.storeError, playground.dismissStoreError));
  }
  if (exportFailure?.session === state.session) notices.push(exportFailure.notice);

  const runExport = () => {
    const failure = exportDraft(draft);
    setExportFailure(
      failure
        ? {
            session: state.session,
            notice: { key: "export", ...failure, onDismiss: () => setExportFailure(null) },
          }
        : null,
    );
  };

  const createAndClose = async (kind: "cell" | "grid") => {
    setMenuOpen(false);
    setLibraryOpen(false);
    await playground.createFromTemplate(kind);
  };

  return (
    <div className={styles.app}>
      <a href="#editor" className={styles.skip}>
        Skip to editor
      </a>
      <div className={styles.rail}>
        <LibraryRail
          store={boot.store}
          revision={playground.revision}
          activeId={draft.entry.id}
          onOpen={playground.open}
          onCreate={() => setMenuOpen(true)}
          onChange={playground.bumpRevision}
          onShowAll={() => setLibraryOpen(true)}
        />
      </div>
      <Gallery
        manifest={manifest}
        code={draft.code}
        editingCopy={state.forked}
        preview={{
          manifest: preview.manifest,
          code: preview.code,
          params: draft.params,
          onGoToLine: goToLine,
        }}
        playback={playback}
        onPlaybackChange={setPlayback}
        statusStore={statusStore}
        actions={
          <>
            <span className={styles.allButton}>
              <Button onClick={() => setLibraryOpen(true)}>All</Button>
            </span>
            <span className={styles.editButton}>
              <Button ref={editButton} onClick={focusEditor}>
                Edit
              </Button>
            </span>
            <Button variant="primary" onClick={runExport}>
              Export
            </Button>
          </>
        }
      />
      <SidePanel
        ref={panel}
        tab={tab}
        onTabChange={setTab}
        code={draft.code}
        onCodeChange={playground.editCode}
        manifest={manifest}
        manifestText={draft.manifestText}
        onManifestChange={playground.editManifest}
        markers={markers}
        revealLine={reveal}
        params={draft.params}
        onParamChange={playground.setParam}
        onParamsReset={playground.resetParams}
        notices={notices}
        drawer={compact ? { open: drawerOpen, onClose: closeDrawer } : null}
      />
      {libraryOpen ? (
        <div className={styles.library}>
          <LibraryPanel
            store={boot.store}
            revision={playground.revision}
            activeId={draft.entry.id}
            onOpen={(entry) => {
              playground.open(entry);
              setLibraryOpen(false);
            }}
            onCreate={() => void createAndClose("cell")}
            onChange={playground.bumpRevision}
            onClose={() => setLibraryOpen(false)}
          />
        </div>
      ) : null}
      {menuOpen ? (
        <NewMenu
          onChoose={(kind) => void createAndClose(kind)}
          onClose={() => setMenuOpen(false)}
        />
      ) : null}
    </div>
  );
}
