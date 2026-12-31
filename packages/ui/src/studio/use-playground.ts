import type { Graph, Sprite } from "@oleh-wallpapers/engine";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import type { ManifestParse } from "../code-editor";
import { type LibraryEntry, type LibraryStoreError, newWallpaperId } from "../library-store";
import type { ParamInput } from "../params-panel";
import { createAutosave } from "./autosave";
import type { Boot } from "./boot";
import { type Fork, initialState, type PlaygroundState, playgroundReducer } from "./draft";
import { reconcileOpenEntry } from "./reconcile";
import { newEntryFromTemplate, type TemplateKind } from "./templates";
import { useThumbnails } from "./use-thumbnails";

export type Playground = {
  state: PlaygroundState;
  revision: number;
  storeError: LibraryStoreError | null;
  dismissStoreError: () => void;
  droppedManifest: string | null;
  dismissDroppedManifest: () => void;
  open: (entry: LibraryEntry) => void;
  createFromTemplate: (kind: TemplateKind) => Promise<void>;
  bumpRevision: () => void;
  editCode: (code: string) => void;
  editManifest: (text: string, parsed: ManifestParse) => void;
  editGraph: (graph: Graph) => void;
  editSprites: (sprites: readonly Sprite[]) => void;
  convertToCode: () => void;
  undoConvert: () => void;
  dismissConvertUndo: () => void;
  setParam: (key: string, value: ParamInput) => void;
  resetParams: () => void;
};

export function usePlayground(boot: Boot): Playground {
  const { store } = boot;
  const [state, dispatch] = useReducer(playgroundReducer, boot.initial, initialState);
  const [revision, setRevision] = useState(0);
  const [storeError, setStoreError] = useState<LibraryStoreError | null>(null);
  const [droppedManifest, setDroppedManifest] = useState<string | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const latestRevision = useRef(revision);
  latestRevision.current = revision;
  const takenIds = useRef<ReadonlySet<string>>(new Set([boot.initial.pkg.manifest.id]));
  const ownWrites = useRef<Set<number>>(new Set());

  const bumpRevision = useCallback(() => setRevision((value) => value + 1), []);

  useThumbnails(store, revision, ({ id, fingerprint, bytes }) => {
    dispatch({ type: "preview-generated", id, fingerprint, bytes });
    bumpRevision();
  });

  const autosave = useMemo(
    () =>
      createAutosave({
        store,
        now: Date.now,
        onWriting: (updatedAt) => ownWrites.current.add(updatedAt),
        onSaved: ({ entry, edits, session }) => {
          dispatch({ type: "saved", id: entry.id, session, updatedAt: entry.updatedAt, edits });
          setStoreError(null);
          bumpRevision();
        },
        onFailed: setStoreError,
        onManifestDropped: setDroppedManifest,
      }),
    [store, bumpRevision],
  );

  useEffect(() => {
    const flush = () => autosave.flush();
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      autosave.flush();
    };
  }, [autosave]);

  const { edits } = state;
  useEffect(() => {
    if (edits > 0) autosave.schedule(stateRef.current.draft, edits, stateRef.current.session);
  }, [autosave, edits]);

  const open = useCallback(
    (entry: LibraryEntry) => {
      if (entry.id === stateRef.current.draft.entry.id) return;
      autosave.flush();
      dispatch({ type: "open", entry });
    },
    [autosave],
  );

  useEffect(() => {
    let live = true;
    const requested = revision;
    store.list().then((result) => {
      if (!live || !result.ok || requested !== latestRevision.current) return;
      takenIds.current = new Set(result.value.map((entry) => entry.pkg.manifest.id));
      const { draft, persisted } = stateRef.current;
      const decision = reconcileOpenEntry(
        { id: draft.entry.id, updatedAt: draft.entry.updatedAt, persisted },
        ownWrites.current,
        result.value,
      );
      if (decision.kind === "keep") return;
      autosave.cancel();
      dispatch({
        type: decision.kind === "replace" ? "replace" : "open",
        entry: decision.entry,
      });
    });
    return () => {
      live = false;
    };
  }, [store, revision, autosave]);

  const createFromTemplate = useCallback(
    async (kind: TemplateKind) => {
      autosave.flush();
      const listed = await store.list();
      if (!listed.ok) return setStoreError(listed.error);
      const entry = newEntryFromTemplate(kind, listed.value);
      const saved = await store.put(entry);
      if (!saved.ok) return setStoreError(saved.error);
      setStoreError(null);
      bumpRevision();
      dispatch({ type: "open", entry });
    },
    [store, autosave, bumpRevision],
  );

  const makeFork = (): Fork => ({
    id: newWallpaperId(),
    takenIds: takenIds.current,
    now: Date.now(),
  });

  return {
    state,
    revision,
    storeError,
    dismissStoreError: () => setStoreError(null),
    droppedManifest,
    dismissDroppedManifest: () => setDroppedManifest(null),
    open,
    createFromTemplate,
    bumpRevision,
    editCode: (code) => dispatch({ type: "edit-code", code, fork: makeFork() }),
    editManifest: (text, parsed) =>
      dispatch({ type: "edit-manifest", text, parsed, fork: makeFork() }),
    editGraph: (graph) => dispatch({ type: "edit-graph", graph, fork: makeFork() }),
    editSprites: (sprites) => dispatch({ type: "edit-sprites", sprites, fork: makeFork() }),
    convertToCode: () => dispatch({ type: "convert-to-code", fork: makeFork() }),
    undoConvert: () => dispatch({ type: "undo-convert" }),
    dismissConvertUndo: () => dispatch({ type: "dismiss-convert-undo" }),
    setParam: (key, value) => dispatch({ type: "set-param", key, value }),
    resetParams: () => dispatch({ type: "reset-params" }),
  };
}
