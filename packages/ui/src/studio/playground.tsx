import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { EditorMarker } from "../code-editor";
import { LibraryPanel, LibraryRail } from "../library";
import { Button } from "../primitives";
import type { Boot } from "./boot";
import { draftEntry } from "./draft";
import { exampleThumbnailUrl } from "./example-thumbnails";
import { exportDraft } from "./export-draft";
import { focusCodeEditor, focusNodeStage } from "./focus-targets";
import { Gallery } from "./gallery";
import { COMPACT_QUERY, useMediaQuery } from "./media-query";
import { NewMenu } from "./new-menu";
import type { PlaygroundNotice } from "./notice-list";
import { otherPackageBytes } from "./package-bytes";
import { pageLayers } from "./page-layers";
import styles from "./playground.module.css";
import { insertPrefetchLinks, prefetchAfterFirstFrame } from "./prefetch-editor";
import { usePreviewSource } from "./preview-source";
import { type EditorTab, SidePanel } from "./side-panel";
import { createStatusStore } from "./status-store";
import { storeErrorNotice } from "./store-error-notice";
import type { TemplateKind } from "./templates";
import { useFullscreen } from "./use-fullscreen";
import { usePlayground } from "./use-playground";

type Reveal = { line: number; nonce: number };
type Problem = { message: string; line: number | null };
type ExportFailureNotice = { session: number; notice: PlaygroundNotice };

export function Studio({ boot }: { boot: Boot }) {
  const playground = usePlayground(boot);
  const { state } = playground;
  const { draft } = state;
  const { manifest } = draft;
  const preview = usePreviewSource(draft, state.session);
  const spritesOtherBytes = useMemo(() => otherPackageBytes(draftEntry(draft, 0).pkg), [draft]);
  const statusStore = useMemo(createStatusStore, []);
  const compact = useMediaQuery(COMPACT_QUERY);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const fullscreenButton = useRef<HTMLButtonElement>(null);
  const fullscreen = useFullscreen(!libraryOpen && !menuOpen, fullscreenButton);

  const [playback, setPlayback] = useState<"playing" | "paused">("playing");
  const isNodeWallpaper = draft.graph !== null;
  const [tab, setTab] = useState<EditorTab>(isNodeWallpaper ? "nodes" : "code");
  const activeTab: EditorTab = tab === "nodes" && !isNodeWallpaper ? "code" : tab;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [reveal, setReveal] = useState<Reveal | undefined>(undefined);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [previewKey, setPreviewKey] = useState(0);
  const [exportFailure, setExportFailure] = useState<ExportFailureNotice | null>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    document.title = `${manifest.name} · Oleh Wallpapers`;
  }, [manifest.name]);

  const tabScope = `${state.openings}:${isNodeWallpaper}`;
  const [seenTabScope, setSeenTabScope] = useState(tabScope);
  if (seenTabScope !== tabScope) {
    setSeenTabScope(tabScope);
    if (isNodeWallpaper) setTab("nodes");
    else if (tab === "nodes") setTab("code");
  }

  useEffect(() => {
    if (!compact && drawerOpen) setDrawerOpen(false);
  }, [compact, drawerOpen]);

  useEffect(
    () => prefetchAfterFirstFrame(statusStore, () => insertPrefetchLinks(document)),
    [statusStore],
  );

  const markers = useMemo<readonly EditorMarker[]>(
    () =>
      problem && problem.line !== null ? [{ line: problem.line, message: problem.message }] : [],
    [problem],
  );

  const goToLine = (line: number) => {
    fullscreen.exit({ restoreFocus: false });
    setTab("code");
    setDrawerOpen(true);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => setReveal((last) => ({ line, nonce: (last?.nonce ?? 0) + 1 }))),
    );
  };

  const focusEditor = useCallback(() => {
    setTab(isNodeWallpaper ? "nodes" : "code");
    setDrawerOpen(true);
    if (isNodeWallpaper) focusNodeStage(panel.current);
    else focusCodeEditor(panel.current);
  }, [isNodeWallpaper]);

  useEffect(() => {
    const onHashChange = () => {
      if (window.location.hash !== "#editor") return;
      history.replaceState(null, "", window.location.pathname + window.location.search);
      focusEditor();
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [focusEditor]);

  const undoConvert = () => {
    playground.undoConvert();
    focusNodeStage(panel.current);
  };

  const dismissConvertUndo = (hadFocus: boolean) => {
    playground.dismissConvertUndo();
    if (hadFocus) focusCodeEditor(panel.current);
  };

  const closeDrawer = () => {
    flushSync(() => setDrawerOpen(false));
    editButton.current?.focus();
  };

  const layers = pageLayers({
    libraryOpen,
    drawerOpen: compact && drawerOpen,
    fullscreen: fullscreen.mode,
  });

  const notices: PlaygroundNotice[] = [];
  if (!boot.persistent) {
    notices.push({
      key: "memory",
      title: "Nothing will be saved",
      message:
        "This browser blocks site storage, so your changes only last until you close the page. Export a wallpaper to keep it.",
    });
  }
  if (playground.droppedManifest !== null) {
    notices.push({
      key: "manifest-dropped",
      title: "Manifest changes were not saved",
      message: `The manifest of ${playground.droppedManifest} had errors when you left it, so only its code was saved. Fix the manifest before you leave next time.`,
      onDismiss: playground.dismissDroppedManifest,
    });
  }
  if (playground.storeError) {
    notices.push(storeErrorNotice(playground.storeError, playground.dismissStoreError));
  }
  if (exportFailure?.session === state.session) notices.push(exportFailure.notice);

  const runExport = async () => {
    const failure = await exportDraft(draft, { thumbnailUrlFor: exampleThumbnailUrl });
    setExportFailure(
      failure
        ? {
            session: state.session,
            notice: { key: "export", ...failure, onDismiss: () => setExportFailure(null) },
          }
        : null,
    );
  };

  const createAndClose = async (kind: TemplateKind) => {
    setMenuOpen(false);
    setLibraryOpen(false);
    await playground.createFromTemplate(kind);
  };

  return (
    <div className={styles.app} data-wide={activeTab === "nodes"}>
      <a href="#editor" inert={layers.rail} className={styles.skip}>
        Skip to editor
      </a>
      <div inert={layers.rail} className={styles.rail}>
        <LibraryRail
          store={boot.store}
          revision={playground.revision}
          activeId={draft.entry.id}
          onOpen={playground.open}
          onCreate={() => setMenuOpen(true)}
          onChange={playground.bumpRevision}
          thumbnailUrlFor={exampleThumbnailUrl}
          onShowAll={() => setLibraryOpen(true)}
          menuOpen={menuOpen}
        />
      </div>
      <Gallery
        manifest={manifest}
        code={draft.code}
        editingCopy={state.forked}
        preview={{
          manifest: preview.manifest,
          code: preview.code,
          sprites: preview.sprites,
          params: draft.params,
          onGoToLine: goToLine,
          onProblem: setProblem,
        }}
        playback={playback}
        onPlaybackChange={setPlayback}
        statusStore={statusStore}
        previewKey={previewKey}
        onRestart={() => {
          setPlayback("playing");
          setPreviewKey((key) => key + 1);
        }}
        inert={layers.gallery}
        stageRef={fullscreen.stageRef}
        stageMode={fullscreen.mode}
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
            <Button ref={fullscreenButton} onClick={fullscreen.toggle}>
              Fullscreen
            </Button>
            <Button variant="primary" onClick={() => void runExport()}>
              Export
            </Button>
          </>
        }
      />
      <SidePanel
        ref={panel}
        session={state.session}
        tab={activeTab}
        onTabChange={setTab}
        code={draft.code}
        onCodeChange={playground.editCode}
        nodes={
          draft.graph
            ? {
                graph: draft.graph,
                errors: draft.graphErrors,
                session: state.session,
                onGraphChange: playground.editGraph,
                onConvert: playground.convertToCode,
              }
            : null
        }
        sprites={draft.sprites}
        onSpritesChange={playground.editSprites}
        spritesOtherBytes={spritesOtherBytes}
        manifest={manifest}
        manifestText={draft.manifestText}
        onManifestChange={playground.editManifest}
        markers={markers}
        revealLine={reveal}
        params={draft.params}
        onParamChange={playground.setParam}
        onParamsReset={playground.resetParams}
        notices={notices}
        convertUndo={
          state.convertedGraph ? { onUndo: undoConvert, onDismiss: dismissConvertUndo } : null
        }
        blocked={layers.side}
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
            onImported={(entry) => {
              playground.open(entry);
              setLibraryOpen(false);
            }}
            onChange={playground.bumpRevision}
            thumbnailUrlFor={exampleThumbnailUrl}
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
