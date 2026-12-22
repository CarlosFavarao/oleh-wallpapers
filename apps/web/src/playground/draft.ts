import {
  type Manifest,
  type ManifestError,
  type ParamValues,
  resolveParams,
} from "@oleh-wallpapers/engine";
import {
  defaultParamInputs,
  type LibraryEntry,
  type ManifestParse,
  type ParamInput,
  type ParamInputs,
  type WallpaperId,
  withFreeIdentity,
} from "@oleh-wallpapers/ui";

export type Draft = {
  readonly entry: LibraryEntry;
  readonly code: string;
  readonly manifestText: string;
  readonly manifest: Manifest;
  readonly manifestErrors: readonly ManifestError[];
  readonly params: ParamInputs;
};

export type PlaygroundState = {
  readonly draft: Draft;
  readonly session: number;
  readonly forked: boolean;
  readonly persisted: boolean;
  readonly identityPending: boolean;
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
  | { type: "set-param"; key: string; value: ParamInput }
  | { type: "reset-params" }
  | { type: "saved"; id: WallpaperId; session: number; updatedAt: number; edits: number };

export function formatManifest(manifest: Manifest): string {
  return JSON.stringify(manifest, null, 2);
}

export function draftFromEntry(entry: LibraryEntry): Draft {
  const { manifest, code } = entry.pkg;
  return {
    entry,
    code,
    manifestText: formatManifest(manifest),
    manifest,
    manifestErrors: [],
    params: defaultParamInputs(manifest.params),
  };
}

export function initialState(entry: LibraryEntry): PlaygroundState {
  return openedState(entry, 0);
}

function openedState(entry: LibraryEntry, session: number): PlaygroundState {
  return {
    draft: draftFromEntry(entry),
    session,
    forked: false,
    persisted: true,
    identityPending: false,
    edits: 0,
    savedEdits: 0,
  };
}

export function hasUnsavedEdits(state: PlaygroundState): boolean {
  return state.edits !== state.savedEdits;
}

export function draftEntry(draft: Draft, updatedAt: number): LibraryEntry {
  return {
    ...draft.entry,
    updatedAt,
    pkg: { ...draft.entry.pkg, manifest: draft.manifest, code: draft.code },
  };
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
  const outcome = { forked: forking, identityPending: false };
  if (forking) return afterEdit(state, forkDraft(typed, parsed.value, fork), outcome);
  if (state.identityPending && fork.takenIds.has(parsed.value.id)) {
    return afterEdit(state, withCopyIdentity(typed, parsed.value, fork), outcome);
  }
  return afterEdit(state, typed, outcome);
}

export function playgroundReducer(
  state: PlaygroundState,
  action: PlaygroundAction,
): PlaygroundState {
  switch (action.type) {
    case "open":
      if (action.entry.id === state.draft.entry.id) return state;
      return openedState(action.entry, state.session + 1);
    case "replace":
      return openedState(action.entry, state.session + 1);
    case "edit-code":
      return editCode(state, action.code, action.fork);
    case "edit-manifest":
      return editManifest(state, action.text, action.parsed, action.fork);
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
