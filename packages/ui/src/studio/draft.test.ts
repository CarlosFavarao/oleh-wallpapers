import {
  compileGraph,
  type Graph,
  type Manifest,
  parseGraph,
  parseManifest,
  parseSprite,
  type Sprite,
} from "@oleh-wallpapers/engine";
import nodesGraphJson from "@oleh-wallpapers/wallpapers/templates/nodes/graph.json";
import { assert, describe, expect, test } from "vitest";
import type { ManifestParse } from "../code-editor";
import {
  contentFingerprint,
  type LibraryEntry,
  newWallpaperId,
  type WallpaperId,
} from "../library-store";
import {
  draftEntry,
  type Fork,
  hasUnsavedEdits,
  initialState,
  type PlaygroundAction,
  type PlaygroundState,
  playgroundReducer,
} from "./draft";

const MANIFEST_JSON = {
  apiVersion: 1,
  id: "plasma",
  name: "Plasma",
  version: "1.0.0",
  author: "Oleh",
  params: {
    speed: { type: "number", label: "Speed", min: 0, max: 5, default: 1 },
    tint: { type: "color", label: "Tint", default: "#ff0000" },
  },
};

function manifestFrom(json: unknown): Manifest {
  const parsed = parseManifest(json);
  assert(parsed.ok);
  return parsed.value;
}

function entry(origin: LibraryEntry["origin"], id = "entry"): LibraryEntry {
  return {
    id: id as WallpaperId,
    origin,
    updatedAt: 10,
    pkg: { manifest: manifestFrom(MANIFEST_JSON), code: "export function main() {}" },
  };
}

function fork(takenIds: string[] = ["plasma"]): Fork {
  return { id: newWallpaperId(), takenIds: new Set(takenIds), now: 99 };
}

function run(state: PlaygroundState, ...actions: PlaygroundAction[]): PlaygroundState {
  return actions.reduce(playgroundReducer, state);
}

function parse(json: unknown): ManifestParse {
  return parseManifest(json);
}

describe("open", () => {
  test("creates a draft with formatted manifest text and default params", () => {
    const state = initialState(entry("user"));
    expect(state.draft.manifestText).toBe(JSON.stringify(state.draft.manifest, null, 2));
    expect(state.draft.params).toEqual({ speed: 1, tint: "#ff0000" });
    expect(state.draft.manifestErrors).toEqual([]);
  });

  test("opening the entry that is already open keeps the draft", () => {
    const edited = run(initialState(entry("user", "same")), {
      type: "edit-code",
      code: "changed",
      fork: fork(),
    });
    const state = run(edited, { type: "open", entry: entry("user", "same") });
    expect(state).toBe(edited);
  });

  test("replace discards the draft even for the same id", () => {
    const state = run(
      initialState(entry("user", "same")),
      { type: "edit-code", code: "changed", fork: fork() },
      { type: "replace", entry: entry("user", "same") },
    );
    expect(state.draft.code).toBe("export function main() {}");
    expect(hasUnsavedEdits(state)).toBe(false);
  });

  test("replaces the draft and starts a new session", () => {
    const state = run(
      initialState(entry("user", "first")),
      { type: "edit-code", code: "changed", fork: fork() },
      { type: "open", entry: entry("user", "second") },
    );
    expect(state.draft.entry.id).toBe("second");
    expect(state.draft.code).toBe("export function main() {}");
    expect(state.session).toBe(1);
    expect(hasUnsavedEdits(state)).toBe(false);
  });
});

describe("edit code", () => {
  test("updates the code of a user entry in place", () => {
    const state = run(initialState(entry("user")), {
      type: "edit-code",
      code: "next",
      fork: fork(),
    });
    expect(state.draft.code).toBe("next");
    expect(state.draft.entry.id).toBe("entry");
    expect(state.forked).toBe(false);
    expect(hasUnsavedEdits(state)).toBe(true);
  });

  test("ignores text equal to the current code", () => {
    const start = initialState(entry("example"));
    const state = run(start, { type: "edit-code", code: start.draft.code, fork: fork() });
    expect(state).toBe(start);
  });

  test("the first edit of an example creates a user copy with a free identity", () => {
    const copyFork = fork();
    const state = run(initialState(entry("example", "example-plasma")), {
      type: "edit-code",
      code: "next",
      fork: copyFork,
    });
    const { draft } = state;
    expect(draft.entry.origin).toBe("user");
    expect(draft.entry.id).toBe(copyFork.id);
    expect(draft.manifest.id).toBe("plasma-2");
    expect(draft.manifest.name).toBe("Plasma (copy)");
    expect(JSON.parse(draft.manifestText).id).toBe("plasma-2");
    expect(state.forked).toBe(true);
  });

  test("later edits go to the same copy", () => {
    const first = fork();
    const state = run(
      initialState(entry("example", "example-plasma")),
      { type: "edit-code", code: "one", fork: first },
      { type: "edit-code", code: "two", fork: fork() },
    );
    expect(state.draft.entry.id).toBe(first.id);
    expect(state.draft.code).toBe("two");
    expect(state.draft.manifest.name).toBe("Plasma (copy)");
  });
});

describe("edit manifest", () => {
  test("an invalid manifest keeps the last valid one and stores the errors", () => {
    const start = initialState(entry("user"));
    const state = run(start, {
      type: "edit-manifest",
      text: "{ broken",
      parsed: parse({ ...MANIFEST_JSON, version: "x" }),
      fork: fork(),
    });
    expect(state.draft.manifest).toBe(start.draft.manifest);
    expect(state.draft.manifestText).toBe("{ broken");
    expect(state.draft.manifestErrors.length).toBeGreaterThan(0);
  });

  test("a valid manifest replaces the previous one and clears the errors", () => {
    const next = { ...MANIFEST_JSON, name: "Renamed" };
    const state = run(
      initialState(entry("user")),
      { type: "edit-manifest", text: "{", parsed: parse({}), fork: fork() },
      {
        type: "edit-manifest",
        text: JSON.stringify(next),
        parsed: parse(next),
        fork: fork(),
      },
    );
    expect(state.draft.manifest.name).toBe("Renamed");
    expect(state.draft.manifestErrors).toEqual([]);
  });

  test("keeps the values of params that still exist and drops the others", () => {
    const next = {
      ...MANIFEST_JSON,
      params: {
        speed: MANIFEST_JSON.params.speed,
        size: { type: "number", label: "Size", min: 1, max: 9, default: 3 },
      },
    };
    const state = run(
      initialState(entry("user")),
      { type: "set-param", key: "speed", value: 4 },
      { type: "edit-manifest", text: JSON.stringify(next), parsed: parse(next), fork: fork() },
    );
    expect(state.draft.params).toEqual({ speed: 4, size: 3 });
  });

  test("drops carried values that no longer fit the new spec", () => {
    const next = {
      ...MANIFEST_JSON,
      params: {
        speed: { type: "number", label: "Speed", min: 0, max: 2, default: 1 },
        tint: { type: "boolean", label: "Tint", default: false },
      },
    };
    const state = run(
      initialState(entry("user")),
      { type: "set-param", key: "speed", value: 4 },
      { type: "edit-manifest", text: JSON.stringify(next), parsed: parse(next), fork: fork() },
    );
    expect(state.draft.params).toEqual({ speed: 1, tint: false });
  });

  test("the first manifest edit of an example creates a copy", () => {
    const next = { ...MANIFEST_JSON, description: "Hello" };
    const state = run(initialState(entry("example", "example-plasma")), {
      type: "edit-manifest",
      text: JSON.stringify(next),
      parsed: parse(next),
      fork: fork(),
    });
    expect(state.draft.entry.origin).toBe("user");
    expect(state.draft.manifest.description).toBe("Hello");
    expect(state.draft.manifest.id).toBe("plasma-2");
  });

  test("an invalid first edit of an example still creates a copy", () => {
    const state = run(initialState(entry("example", "example-plasma")), {
      type: "edit-manifest",
      text: "{",
      parsed: parse({}),
      fork: fork(),
    });
    expect(state.draft.entry.origin).toBe("user");
    expect(state.draft.manifest.name).toBe("Plasma (copy)");
    expect(state.draft.manifestText).toBe("{");
  });
});

describe("invalid first manifest edit of an example", () => {
  const FIXED = { ...MANIFEST_JSON, description: "fixed" };

  test("keeps the free id once the manifest becomes valid again", () => {
    const state = run(
      initialState(entry("example", "example-plasma")),
      { type: "edit-manifest", text: "{", parsed: parse({}), fork: fork() },
      {
        type: "edit-manifest",
        text: JSON.stringify(FIXED),
        parsed: parse(FIXED),
        fork: fork(),
      },
    );
    expect(state.draft.manifest.id).toBe("plasma-2");
    expect(state.draft.manifest.name).toBe("Plasma (copy)");
    expect(state.draft.manifest.description).toBe("fixed");
    expect(JSON.parse(state.draft.manifestText).id).toBe("plasma-2");
    expect(state.identityPending).toBe(false);
  });

  test("respects an id the user chose that is free", () => {
    const chosen = { ...MANIFEST_JSON, id: "my-own", name: "Mine" };
    const state = run(
      initialState(entry("example", "example-plasma")),
      { type: "edit-manifest", text: "{", parsed: parse({}), fork: fork() },
      {
        type: "edit-manifest",
        text: JSON.stringify(chosen),
        parsed: parse(chosen),
        fork: fork(),
      },
    );
    expect(state.draft.manifest.id).toBe("my-own");
    expect(state.draft.manifest.name).toBe("Mine");
  });
});

describe("params", () => {
  test("set and reset", () => {
    const changed = run(initialState(entry("example")), {
      type: "set-param",
      key: "speed",
      value: 3,
    });
    expect(changed.draft.params.speed).toBe(3);
    expect(changed.draft.entry.origin).toBe("example");
    expect(run(changed, { type: "reset-params" }).draft.params.speed).toBe(1);
  });
});

describe("saving", () => {
  test("draftEntry carries the edited code and manifest", () => {
    const state = run(initialState(entry("user")), {
      type: "edit-code",
      code: "next",
      fork: fork(),
    });
    const saved = draftEntry(state.draft, 500);
    expect(saved.updatedAt).toBe(500);
    expect(saved.pkg.code).toBe("next");
  });

  describe("the preview", () => {
    const PREVIEW = new Uint8Array([1, 2, 3]);

    function withPreview(origin: LibraryEntry["origin"]): LibraryEntry {
      const base = entry(origin);
      return { ...base, pkg: { ...base.pkg, preview: PREVIEW } };
    }

    test("is kept while the content is the one the preview was made for", () => {
      const state = initialState(withPreview("user"));
      expect(draftEntry(state.draft, 500).pkg.preview).toBe(PREVIEW);
    });

    test("is dropped once the code changes", () => {
      const state = run(initialState(withPreview("user")), {
        type: "edit-code",
        code: "next",
        fork: fork(),
      });
      expect("preview" in draftEntry(state.draft, 500).pkg).toBe(false);
    });

    test("is dropped once a saved param default changes", () => {
      const state = run(initialState(withPreview("user")), {
        type: "edit-manifest",
        text: "{}",
        parsed: parse({
          ...MANIFEST_JSON,
          params: { ...MANIFEST_JSON.params, speed: { ...MANIFEST_JSON.params.speed, default: 3 } },
        }),
        fork: fork(),
      });
      expect("preview" in draftEntry(state.draft, 500).pkg).toBe(false);
    });

    test("is kept when only the name changes", () => {
      const state = run(initialState(withPreview("user")), {
        type: "edit-manifest",
        text: "{}",
        parsed: parse({ ...MANIFEST_JSON, name: "Renamed" }),
        fork: fork(),
      });
      expect(draftEntry(state.draft, 500).pkg.preview).toBe(PREVIEW);
    });

    function generated(state: PlaygroundState, bytes: Uint8Array<ArrayBuffer>): PlaygroundState {
      return playgroundReducer(state, {
        type: "preview-generated",
        id: state.draft.entry.id,
        fingerprint: contentFingerprint(draftEntry(state.draft, 0).pkg),
        bytes,
      });
    }

    test("a thumbnail generated after opening survives a rename", () => {
      const bytes = new Uint8Array([7, 7]);
      const state = run(generated(initialState(entry("user")), bytes), {
        type: "edit-manifest",
        text: "{}",
        parsed: parse({ ...MANIFEST_JSON, name: "Renamed" }),
        fork: fork(),
      });
      expect(draftEntry(state.draft, 500).pkg.preview).toBe(bytes);
    });

    test("a thumbnail regenerated after a code edit survives a rename", () => {
      const bytes = new Uint8Array([5, 5]);
      const edited = run(initialState(entry("user")), {
        type: "edit-code",
        code: "next",
        fork: fork(),
      });
      expect("preview" in draftEntry(edited.draft, 1).pkg).toBe(false);
      const state = run(generated(edited, bytes), {
        type: "edit-manifest",
        text: "{}",
        parsed: parse({ ...MANIFEST_JSON, name: "Renamed again" }),
        fork: fork(),
      });
      expect(draftEntry(state.draft, 500).pkg.preview).toBe(bytes);
    });

    test("a thumbnail made for other content is not adopted", () => {
      const state = playgroundReducer(initialState(entry("user")), {
        type: "preview-generated",
        id: entry("user").id,
        fingerprint: "stale",
        bytes: new Uint8Array([1]),
      });
      expect("preview" in draftEntry(state.draft, 1).pkg).toBe(false);
    });

    test("an edited copy of an example does not inherit the example preview", () => {
      const state = run(initialState(withPreview("example")), {
        type: "edit-code",
        code: "next",
        fork: fork(),
      });
      expect(draftEntry(state.draft, 500).origin).toBe("user");
      expect("preview" in draftEntry(state.draft, 500).pkg).toBe(false);
    });
  });

  test("a saved report clears the unsaved flag only up to the saved edit", () => {
    const edited = run(
      initialState(entry("user")),
      { type: "edit-code", code: "one", fork: fork() },
      { type: "edit-code", code: "two", fork: fork() },
    );
    const partial = run(edited, {
      type: "saved",
      id: "entry" as WallpaperId,
      session: 0,
      updatedAt: 70,
      edits: 1,
    });
    expect(hasUnsavedEdits(partial)).toBe(true);
    expect(partial.draft.entry.updatedAt).toBe(70);
    const complete = run(partial, {
      type: "saved",
      id: "entry" as WallpaperId,
      session: 0,
      updatedAt: 80,
      edits: 2,
    });
    expect(hasUnsavedEdits(complete)).toBe(false);
  });

  test("a saved report from an older session is ignored", () => {
    const edited = run(initialState(entry("user", "same")), {
      type: "edit-code",
      code: "changed",
      fork: fork(),
    });
    const reopened = run(edited, { type: "replace", entry: entry("user", "same") });
    const state = run(
      reopened,
      { type: "edit-code", code: "again", fork: fork() },
      { type: "saved", id: "same" as WallpaperId, session: 0, updatedAt: 70, edits: 1 },
    );
    expect(hasUnsavedEdits(state)).toBe(true);
    expect(state.draft.entry.updatedAt).toBe(10);
  });

  test("a copy is not persisted until its first save", () => {
    const state = run(initialState(entry("example", "example-plasma")), {
      type: "edit-code",
      code: "next",
      fork: fork(),
    });
    expect(state.persisted).toBe(false);
    const saved = run(state, {
      type: "saved",
      id: state.draft.entry.id,
      session: 0,
      updatedAt: 5,
      edits: 1,
    });
    expect(saved.persisted).toBe(true);
  });

  test("a saved report for another entry is ignored", () => {
    const start = initialState(entry("user"));
    const state = run(start, {
      type: "saved",
      id: "other" as WallpaperId,
      session: 0,
      updatedAt: 70,
      edits: 1,
    });
    expect(state).toBe(start);
  });
});

const NODES_MANIFEST_JSON = {
  apiVersion: 1,
  id: "untitled",
  name: "Untitled",
  version: "1.0.0",
  author: "Me",
  params: { speed: { type: "number", label: "Speed", min: 0.1, max: 4, step: 0.1, default: 1 } },
};

function nodesGraph(): Graph {
  const parsed = parseGraph(nodesGraphJson);
  assert(parsed.ok);
  return parsed.value;
}

function nodesEntry(origin: LibraryEntry["origin"], id = "entry"): LibraryEntry {
  const manifest = manifestFrom(NODES_MANIFEST_JSON);
  const graph = nodesGraph();
  const compiled = compileGraph(graph, manifest);
  assert(compiled.ok);
  return {
    id: id as WallpaperId,
    origin,
    updatedAt: 10,
    pkg: { manifest, code: compiled.value, graph },
  };
}

function withUnknownParam(graph: Graph): Graph {
  return {
    ...graph,
    nodes: graph.nodes.map((node) =>
      node.id === "speed" ? { ...node, values: { name: "missing" } } : node,
    ),
  };
}

function withRemapMin(graph: Graph, inMin: number): Graph {
  return {
    ...graph,
    nodes: graph.nodes.map((node) =>
      node.id === "level" ? { ...node, values: { ...node.values, inMin } } : node,
    ),
  };
}

describe("node graphs", () => {
  test("opening keeps the stored code and reports no errors for a valid graph", () => {
    const entryWithGraph = nodesEntry("user");
    const state = initialState(entryWithGraph);
    expect(state.draft.graph).toEqual(entryWithGraph.pkg.graph);
    expect(state.draft.graphErrors).toEqual([]);
    expect(state.draft.code).toBe(entryWithGraph.pkg.code);
  });

  test("opening a package whose graph does not compile keeps the code and lists the errors", () => {
    const broken = nodesEntry("user");
    const entryWithBadGraph = {
      ...broken,
      pkg: { ...broken.pkg, graph: withUnknownParam(nodesGraph()) },
    };
    const { draft } = initialState(entryWithBadGraph);
    expect(draft.code).toBe(broken.pkg.code);
    expect(draft.graphErrors.length).toBeGreaterThan(0);
  });

  test("editing the graph compiles it and replaces the code", () => {
    const start = initialState(nodesEntry("user"));
    const graph = withRemapMin(nodesGraph(), 2);
    const state = run(start, { type: "edit-graph", graph, fork: fork() });
    const expected = compileGraph(graph, start.draft.manifest);
    assert(expected.ok);
    expect(state.draft.graph).toBe(graph);
    expect(state.draft.code).toBe(expected.value);
    expect(state.draft.graphErrors).toEqual([]);
    expect(hasUnsavedEdits(state)).toBe(true);
  });

  test("a graph with errors keeps the last good code and reports the errors", () => {
    const start = initialState(nodesEntry("user"));
    const state = run(start, {
      type: "edit-graph",
      graph: withUnknownParam(nodesGraph()),
      fork: fork(),
    });
    expect(state.draft.code).toBe(start.draft.code);
    expect(state.draft.graphErrors.length).toBeGreaterThan(0);
  });

  test("fixing the graph clears the errors and compiles again", () => {
    const state = run(
      initialState(nodesEntry("user")),
      { type: "edit-graph", graph: withUnknownParam(nodesGraph()), fork: fork() },
      { type: "edit-graph", graph: withRemapMin(nodesGraph(), 3), fork: fork() },
    );
    expect(state.draft.graphErrors).toEqual([]);
  });

  test("editing the manifest recompiles the graph", () => {
    const start = initialState(nodesEntry("user"));
    const text = JSON.stringify({ ...NODES_MANIFEST_JSON, params: {} });
    const state = run(start, {
      type: "edit-manifest",
      text,
      parsed: parse(JSON.parse(text)),
      fork: fork(),
    });
    expect(state.draft.graphErrors.length).toBeGreaterThan(0);
    const restored = JSON.stringify(NODES_MANIFEST_JSON);
    const fixed = run(state, {
      type: "edit-manifest",
      text: restored,
      parsed: parse(JSON.parse(restored)),
      fork: fork(),
    });
    expect(fixed.draft.graphErrors).toEqual([]);
    expect(fixed.draft.code).toBe(start.draft.code);
  });

  test("the first graph edit of an example creates a user copy", () => {
    const copyFork = fork();
    const state = run(initialState(nodesEntry("example", "example-nodes")), {
      type: "edit-graph",
      graph: withRemapMin(nodesGraph(), 2),
      fork: copyFork,
    });
    expect(state.draft.entry.origin).toBe("user");
    expect(state.draft.entry.id).toBe(copyFork.id);
    expect(state.forked).toBe(true);
  });

  test("the saved entry carries the graph", () => {
    const graph = withRemapMin(nodesGraph(), 2);
    const state = run(initialState(nodesEntry("user")), {
      type: "edit-graph",
      graph,
      fork: fork(),
    });
    expect(draftEntry(state.draft, 5).pkg.graph).toBe(graph);
  });

  test("converting drops the graph, keeps the code and offers undo", () => {
    const start = initialState(nodesEntry("user"));
    const state = run(start, { type: "convert-to-code", fork: fork() });
    expect(state.draft.graph).toBeNull();
    expect(state.draft.code).toBe(start.draft.code);
    expect(state.convertedGraph).toBe(start.draft.graph);
    expect("graph" in draftEntry(state.draft, 5).pkg).toBe(false);
  });

  test("undo gives the graph back and clears the undo offer", () => {
    const start = initialState(nodesEntry("user"));
    const state = run(start, { type: "convert-to-code", fork: fork() }, { type: "undo-convert" });
    expect(state.draft.graph).toEqual(start.draft.graph);
    expect(state.convertedGraph).toBeNull();
    expect(draftEntry(state.draft, 5).pkg.graph).toEqual(start.draft.graph);
  });

  test("editing code after converting ends the undo offer", () => {
    const state = run(
      initialState(nodesEntry("user")),
      { type: "convert-to-code", fork: fork() },
      { type: "edit-code", code: "export function main() {}", fork: fork() },
    );
    expect(state.convertedGraph).toBeNull();
  });

  test("forking an example by editing its graph keeps the session", () => {
    const start = initialState(nodesEntry("example", "example-nodes"));
    const state = run(start, {
      type: "edit-graph",
      graph: withRemapMin(nodesGraph(), 2),
      fork: fork(),
    });
    expect(state.draft.entry.id).not.toBe(start.draft.entry.id);
    expect(state.session).toBe(start.session);
    expect(state.openings).toBe(start.openings);
  });

  test("opening counts as an opening and a replace of the open entry does not", () => {
    const start = initialState(nodesEntry("user", "first"));
    const opened = run(start, { type: "open", entry: nodesEntry("user", "second") });
    expect(opened.openings).toBe(1);
    expect(opened.session).toBe(1);
    const replaced = run(opened, { type: "replace", entry: nodesEntry("user", "second") });
    expect(replaced.openings).toBe(1);
    expect(replaced.session).toBe(2);
  });

  test("converting an example creates a user copy", () => {
    const state = run(initialState(nodesEntry("example", "example-nodes")), {
      type: "convert-to-code",
      fork: fork(),
    });
    expect(state.draft.entry.origin).toBe("user");
    expect(state.forked).toBe(true);
  });
});

function spriteNamed(name: string): Sprite {
  const parsed = parseSprite(name, {
    spriteVersion: 1,
    width: 1,
    height: 1,
    chars: ["#"],
    fg: ["ffffff"],
  });
  assert(parsed.ok);
  return parsed.value;
}

describe("edit sprites", () => {
  test("opens with the sprites of the package", () => {
    const hero = spriteNamed("hero");
    const start = initialState({
      ...entry("user"),
      pkg: { ...entry("user").pkg, sprites: [hero] },
    });
    expect(start.draft.sprites).toEqual([hero]);
    expect(initialState(entry("user")).draft.sprites).toEqual([]);
  });

  test("updates a user entry in place and counts as an edit", () => {
    const sprites = [spriteNamed("hero")];
    const state = run(initialState(entry("user")), { type: "edit-sprites", sprites, fork: fork() });
    expect(state.draft.sprites).toBe(sprites);
    expect(state.draft.entry.id).toBe("entry");
    expect(state.forked).toBe(false);
    expect(hasUnsavedEdits(state)).toBe(true);
    expect(draftEntry(state.draft, 5).pkg.sprites).toEqual(sprites);
  });

  test("forks an example into a user copy", () => {
    const state = run(initialState(entry("example", "example-id")), {
      type: "edit-sprites",
      sprites: [spriteNamed("hero")],
      fork: fork(),
    });
    expect(state.draft.entry.origin).toBe("user");
    expect(state.draft.entry.id).not.toBe("example-id");
    expect(state.forked).toBe(true);
    expect(state.persisted).toBe(false);
  });

  test("removing every sprite leaves none in the saved package", () => {
    const state = run(
      initialState(entry("user")),
      { type: "edit-sprites", sprites: [spriteNamed("hero")], fork: fork() },
      { type: "edit-sprites", sprites: [], fork: fork() },
    );
    expect("sprites" in draftEntry(state.draft, 5).pkg).toBe(false);
  });

  test("the same list is not an edit", () => {
    const start = initialState(entry("user"));
    const state = run(start, { type: "edit-sprites", sprites: start.draft.sprites, fork: fork() });
    expect(state).toBe(start);
  });
});

describe("scene graphs that use the sprites of the package", () => {
  const SCENE_GRAPH = {
    graphVersion: 2,
    nodes: [
      {
        id: "body",
        type: "spriteLayer",
        position: { x: 0, y: 0 },
        values: { sprite: "hero" },
      },
      { id: "scene", type: "scene", position: { x: 300, y: 0 } },
    ],
    edges: [{ from: { node: "body", port: "layer" }, to: { node: "scene", port: "layer1" } }],
  };

  function sceneEntry(sprites: Sprite[]): LibraryEntry {
    const graph = parseGraph(SCENE_GRAPH);
    assert(graph.ok);
    const base = entry("user");
    return { ...base, pkg: { ...base.pkg, graph: graph.value, sprites } };
  }

  test("opens without errors when the sprite is in the package", () => {
    expect(initialState(sceneEntry([spriteNamed("hero")])).draft.graphErrors).toEqual([]);
  });

  test("flags a sprite that is not in the package and clears it when it is imported", () => {
    const missing = initialState(sceneEntry([]));
    expect(missing.draft.graphErrors.map((error) => error.message)).toEqual([
      'refers to the sprite "hero", which is not in the package',
    ]);
    const imported = run(missing, {
      type: "edit-sprites",
      sprites: [spriteNamed("hero")],
      fork: fork(),
    });
    expect(imported.draft.graphErrors).toEqual([]);
    expect(imported.draft.code).toContain("hero");
  });

  test("keeps editing the graph valid while the sprite is in the package", () => {
    const state = run(initialState(sceneEntry([spriteNamed("hero")])), {
      type: "edit-graph",
      graph: parseGraphOf(SCENE_GRAPH),
      fork: fork(),
    });
    expect(state.draft.graphErrors).toEqual([]);
  });
});

function parseGraphOf(json: unknown): Graph {
  const parsed = parseGraph(json);
  assert(parsed.ok);
  return parsed.value;
}
