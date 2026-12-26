import type { Graph, GroupId, NodeId, Sprite } from "@oleh-wallpapers/engine";
import { ReactFlowProvider } from "@xyflow/react";
import { useCallback, useMemo, useRef, useState } from "react";
import type { EditGroups } from "./group-ports";
import type { View } from "./initial-view";
import styles from "./layout.module.css";
import { findGroup } from "./node-spec";
import type { NodeEditorProps } from "./props";
import { applyScope, type PathItem, scopeErrors, scopeOf, validPath } from "./scope";
import { useEditHistory } from "./use-edit-history";
import { Workspace } from "./workspace";

const NO_SPRITES: readonly Sprite[] = [];

export function EditorView({
  graph,
  manifest,
  errors,
  sprites = NO_SPRITES,
  onChange,
  footer,
}: NodeEditorProps) {
  const [path, setPath] = useState<readonly PathItem[]>([]);
  const [arrival, setArrival] = useState<string | null>(null);
  const [restoreView, setRestoreView] = useState<View | null>(null);
  const savedViews = useRef<View[]>([]);
  const [announcement, setAnnouncement] = useState({ text: "", count: 0 });
  const announce = useCallback((text: string) => {
    setAnnouncement((current) => ({ text, count: current.count + 1 }));
  }, []);
  const history = useEditHistory(graph, onChange, announce);
  const here = useMemo(() => validPath(graph, path), [graph, path]);
  const scope = useMemo(() => scopeOf(graph, here), [graph, here]);
  const scoped = useMemo(() => scopeErrors(errors, here, scope.nodes), [errors, here, scope]);
  const trail = here.map((item) => ({
    key: item.group,
    name: findGroup(graph, item.group)?.name ?? item.group,
  }));
  const latest = useRef({ graph, here });
  latest.current = { graph, here };
  const { commit: record } = history;

  const commit = useCallback(
    (next: Graph, message: string) =>
      record(applyScope(latest.current.graph, latest.current.here, next), message),
    [record],
  );

  const commitGroups = useCallback<EditGroups>(
    (change, message) => record(change(latest.current.graph), message),
    [record],
  );

  const onEnter = useCallback(
    (via: NodeId, group: GroupId, view: View) => {
      const { graph: full, here: current } = latest.current;
      const entered = findGroup(full, group);
      savedViews.current.length = current.length;
      savedViews.current.push(view);
      setRestoreView(null);
      setArrival(entered?.nodes.find((node) => node.type === "groupInput")?.id ?? null);
      setPath([...current, { group, via }]);
      announce(`Entered group ${entered?.name ?? group}`);
    },
    [announce],
  );

  const onLeaveTo = useCallback(
    (depth: number) => {
      const { graph: full, here: current } = latest.current;
      const left = current[depth];
      const name = findGroup(full, current.at(-1)?.group)?.name ?? "the group";
      setRestoreView(savedViews.current[depth] ?? null);
      savedViews.current.length = depth;
      setArrival(left?.via ?? null);
      setPath(current.slice(0, depth));
      announce(`Left ${name}`);
    },
    [announce],
  );

  return (
    <>
      <ReactFlowProvider key={here.map((item) => `${item.group}/${item.via}`).join(">")}>
        <Workspace
          graph={scope}
          manifest={manifest}
          errors={scoped}
          sprites={sprites}
          footer={footer}
          trail={trail}
          initialFocus={arrival}
          restoreView={restoreView}
          canUndo={history.canUndo}
          commit={commit}
          commitGroups={commitGroups}
          announce={announce}
          undo={history.undo}
          undoTarget={history.undoTarget}
          onEnter={onEnter}
          onLeaveTo={onLeaveTo}
        />
      </ReactFlowProvider>
      <div className={styles.live} role="status" aria-live="polite">
        <span key={announcement.count}>{announcement.text}</span>
      </div>
    </>
  );
}
