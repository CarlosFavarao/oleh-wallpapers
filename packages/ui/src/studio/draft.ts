import {
  compileGraph,
  type Graph,
  type GraphError,
  type Manifest,
  type ManifestError,
  type ParamValues,
  resolveParams,
  type Sprite,
  type WallpaperPackage,
} from "@oleh-wallpapers/engine";
import type { ManifestParse } from "../code-editor";
import { withFreeIdentity } from "../library";
import { contentFingerprint, type LibraryEntry, type WallpaperId } from "../library-store";
import { defaultParamInputs, type ParamInput, type ParamInputs } from "../params-panel";

export type Draft = {
  readonly entry: LibraryEntry;
  readonly code: string;
  readonly graph: Graph | null;
  readonly graphErrors: readonly GraphError[];
  readonly sprites: readonly Sprite[];
  readonly manifestText: string;
  readonly manifest: Manifest;
  readonly manifestErrors: readonly ManifestError[];
  readonly params: ParamInputs;
};

export type PlaygroundState = {
  readonly draft: Draft;
  readonly session: number;
  readonly openings: number;
  readonly forked: boolean;
  readonly persisted: boolean;
  readonly identityPending: boolean;
  readonly convertedGraph: Graph | null;
  readonly edits: number;
  readonly savedEdits: number;
};

export type Fork = {
  readonly id: WallpaperId;
  readonly takenIds: ReadonlySet<string>;
  readonly now: number;
};

export type PlaygroundAction =
  | { type: "open"; entry: LibraryEntry }
  | { type: "replace"; entry: LibraryEntry }
  | { type: "edit-code"; code: string; fork: Fork }
  | { type: "edit-manifest"; text: string; parsed: ManifestParse; fork: Fork }
  | { type: "edit-graph"; graph: Graph; fork: Fork }
  | { type: "edit-sprites"; sprites: readonly Sprite[]; fork: Fork }
  | { type: "convert-to-code"; fork: Fork }
  | { type: "undo-convert" }
  | { type: "dismiss-convert-undo" }
  | { type: "set-param"; key: string; value: ParamInput }
  | { type: "reset-params" }
  | {
      type: "preview-generated";
      id: WallpaperId;
      fingerprint: string;
      bytes: Uint8Array<ArrayBuffer>;
    }
  | { type: "saved"; id: WallpaperId; session: number; updatedAt: number; edits: number };

export function formatManifest(manifest: Manifest): string {
  return JSON.stringify(manifest, null, 2);
}

function spriteNames(sprites: readonly Sprite[]): string[] {
  return sprites.map((sprite) => sprite.name);
}

function graphProblems(
  graph: Graph | null,
  manifest: Manifest,
  sprites: readonly Sprite[],
): readonly GraphError[] {
  if (!graph) return [];
  const compiled = compileGraph(graph, manifest, spriteNames(sprites));
  return compiled.ok ? [] : compiled.error;
}

export function draftFromEntry(entry: LibraryEntry): Draft {
  const { manifest, code, graph = null, sprites = [] } = entry.pkg;
  return {
    entry,
    code,
    graph,
    graphErrors: graphProblems(graph, manifest, sprites),
    sprites,
    manifestText: formatManifest(manifest),
    manifest,
    manifestErrors: [],
    params: defaultParamInputs(manifest.params),
  };
}

export function initialState(entry: LibraryEntry): PlaygroundState {
  return openedState(entry, 0, 0);
}

function openedState(entry: LibraryEntry, session: number, openings: number): PlaygroundState {
  return {
    draft: draftFromEntry(entry),
    session,
    openings,
    forked: false,
    persisted: true,
    identityPending: false,
    convertedGraph: null,
    edits: 0,
    savedEdits: 0,
  };
}

export function hasUnsavedEdits(state: PlaygroundState): boolean {
  return state.edits !== state.savedEdits;
}

function packageOf(draft: Draft): WallpaperPackage {
  const { graph: _graph, sprites: _sprites, ...rest } = draft.entry.pkg;
  return {
    ...rest,
    manifest: draft.manifest,
    code: draft.code,
    ...(draft.graph && { graph: draft.graph }),
    ...(draft.sprites.length > 0 && { sprites: [...draft.sprites] }),
  };
}

function withoutPreview(pkg: WallpaperPackage): WallpaperPackage {
  const { preview: _preview, ...rest } = pkg;
  return rest;
}

function keepsPreview(draft: Draft, pkg: WallpaperPackage): boolean {
  return contentFingerprint(pkg) === contentFingerprint(draft.entry.pkg);
}

export function draftEntry(draft: Draft, updatedAt: number): LibraryEntry {
  const pkg = packageOf(draft);
  return { ...draft.entry, updatedAt, pkg: keepsPreview(draft, pkg) ? pkg : withoutPreview(pkg) };
}

function recompiled(draft: Draft): Draft {
  if (!draft.graph) return draft;
  const compiled = compileGraph(draft.graph, draft.manifest, spriteNames(draft.sprites));
  if (!compiled.ok) return { ...draft, graphErrors: compiled.error };
  return { ...draft, code: compiled.value, graphErrors: [] };
}

function carryParams(previous: ParamInputs, manifest: Manifest): ParamInputs {
  const values: ParamValues = resolveParams(manifest, { ...previous });
  return values;
}

function withCopyIdentity(draft: Draft, manifest: Manifest, fork: Fork): Draft {
  const copyManifest = withFreeIdentity(manifest, fork.takenIds, "copy");
  return {
    ...draft,
    entry: { ...draft.entry, pkg: { ...draft.entry.pkg, manifest: copyManifest } },
    manifest: copyManifest,
    manifestText: formatManifest(copyManifest),
  };
}

function forkDraft(draft: Draft, manifest: Manifest, fork: Fork): Draft {
  const copy = withCopyIdentity(draft, manifest, fork);
  return {
    ...copy,
    entry: { id: fork.id, origin: "user", updatedAt: fork.now, pkg: copy.entry.pkg },
  };
}

type EditOutcome = { forked: boolean; identityPending: boolean };

function afterEdit(
  state: PlaygroundState,
  draft: Draft,
  { forked, identityPending }: EditOutcome,
): PlaygroundState {
  return {
    ...state,
    draft,
    forked: state.forked || forked,
    persisted: forked ? false : state.persisted,
    identityPending,
    convertedGraph: null,
    edits: state.edits + 1,
  };
}

function editCode(state: PlaygroundState, code: string, fork: Fork): PlaygroundState {
  if (code === state.draft.code) return state;
  const forking = state.draft.entry.origin === "example";
  const base = forking ? forkDraft(state.draft, state.draft.manifest, fork) : state.draft;
  return afterEdit(
    state,
    { ...base, code },
    { forked: forking, identityPending: state.identityPending },
  );
}

function editManifest(
  state: PlaygroundState,
  text: string,
  parsed: ManifestParse,
  fork: Fork,
): PlaygroundState {
  const { draft } = state;
  if (text === draft.manifestText) return state;
  const forking = draft.entry.origin === "example";
  if (!parsed.ok) {
    const base = forking ? forkDraft(draft, draft.manifest, fork) : draft;
    return afterEdit(
      state,
      { ...base, manifestText: text, manifestErrors: parsed.error },
      { forked: forking, identityPending: state.identityPending || forking },
    );
  }
  const typed: Draft = {
    ...draft,
    manifestText: text,
    manifest: parsed.value,
    manifestErrors: [],
    params: carryParams(draft.params, parsed.value),
  };
  const compiled = recompiled(typed);
  const outcome = { forked: forking, identityPending: false };
  if (forking) return afterEdit(state, forkDraft(compiled, parsed.value, fork), outcome);
  if (state.identityPending && fork.takenIds.has(parsed.value.id)) {
    return afterEdit(state, withCopyIdentity(compiled, parsed.value, fork), outcome);
  }
  return afterEdit(state, compiled, outcome);
}

function editGraph(state: PlaygroundState, graph: Graph, fork: Fork): PlaygroundState {
  const { draft } = state;
  if (graph === draft.graph) return state;
  const forking = draft.entry.origin === "example";
  const base = forking ? forkDraft(draft, draft.manifest, fork) : draft;
  return afterEdit(state, recompiled({ ...base, graph }), {
    forked: forking,
    identityPending: state.identityPending,
  });
}

function editSprites(
  state: PlaygroundState,
  sprites: readonly Sprite[],
  fork: Fork,
): PlaygroundState {
  const { draft } = state;
  if (sprites === draft.sprites) return state;
  const forking = draft.entry.origin === "example";
  const base = forking ? forkDraft(draft, draft.manifest, fork) : draft;
  return afterEdit(state, recompiled({ ...base, sprites }), {
    forked: forking,
    identityPending: state.identityPending,
  });
}

function convertToCode(state: PlaygroundState, fork: Fork): PlaygroundState {
  const { draft } = state;
  if (!draft.graph) return state;
  const forking = draft.entry.origin === "example";
  const base = forking ? forkDraft(draft, draft.manifest, fork) : draft;
  const converted = afterEdit(
    state,
    { ...base, graph: null, graphErrors: [] },
    { forked: forking, identityPending: state.identityPending },
  );
  return { ...converted, convertedGraph: draft.graph };
}

function undoConvert(state: PlaygroundState): PlaygroundState {
  const { convertedGraph, draft } = state;
  if (!convertedGraph) return state;
  return afterEdit(state, recompiled({ ...draft, graph: convertedGraph }), {
    forked: false,
    identityPending: state.identityPending,
  });
}

export function playgroundReducer(
  state: PlaygroundState,
  action: PlaygroundAction,
): PlaygroundState {
  switch (action.type) {
    case "open":
      if (action.entry.id === state.draft.entry.id) return state;
      return openedState(action.entry, state.session + 1, state.openings + 1);
    case "replace":
      return openedState(action.entry, state.session + 1, state.openings);
    case "edit-code":
      return editCode(state, action.code, action.fork);
    case "edit-manifest":
      return editManifest(state, action.text, action.parsed, action.fork);
    case "edit-graph":
      return editGraph(state, action.graph, action.fork);
    case "edit-sprites":
      return editSprites(state, action.sprites, action.fork);
    case "convert-to-code":
      return convertToCode(state, action.fork);
    case "undo-convert":
      return undoConvert(state);
    case "dismiss-convert-undo":
      return state.convertedGraph ? { ...state, convertedGraph: null } : state;
    case "set-param":
      return {
        ...state,
        draft: { ...state.draft, params: { ...state.draft.params, [action.key]: action.value } },
      };
    case "reset-params":
      return {
        ...state,
        draft: { ...state.draft, params: defaultParamInputs(state.draft.manifest.params) },
      };
    case "preview-generated": {
      const { draft } = state;
      if (draft.entry.id !== action.id) return state;
      const pkg = packageOf(draft);
      if (contentFingerprint(pkg) !== action.fingerprint) return state;
      const entry = { ...draft.entry, pkg: { ...pkg, preview: action.bytes } };
      return { ...state, draft: { ...draft, entry } };
    }
    case "saved": {
      const { entry } = state.draft;
      if (entry.id !== action.id || state.session !== action.session) return state;
      return {
        ...state,
        draft: { ...state.draft, entry: { ...entry, updatedAt: action.updatedAt } },
        persisted: true,
        savedEdits: Math.max(state.savedEdits, action.edits),
      };
    }
  }
}
