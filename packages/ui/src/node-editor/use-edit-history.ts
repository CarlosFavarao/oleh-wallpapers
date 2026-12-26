import type { Graph } from "@oleh-wallpapers/engine";
import { useCallback, useRef, useState } from "react";

const MAX_ENTRIES = 100;
const COALESCE_MS = 1000;

type Entry = { readonly graph: Graph; readonly message: string; readonly at: number };

export function useEditHistory(
  graph: Graph,
  onChange: (graph: Graph) => void,
  announce: (text: string) => void,
) {
  const current = useRef(graph);
  current.current = graph;
  const entries = useRef<readonly Entry[]>([]);
  const [depth, setDepth] = useState(0);

  const commit = useCallback(
    (next: Graph, message: string) => {
      const now = Date.now();
      const last = entries.current.at(-1);
      const repeated =
        last !== undefined && last.message === message && now - last.at < COALESCE_MS;
      const base = repeated ? entries.current.slice(0, -1) : entries.current;
      const before = repeated && last ? last.graph : current.current;
      entries.current = [...base, { graph: before, message, at: now }].slice(-MAX_ENTRIES);
      setDepth(entries.current.length);
      onChange(next);
      announce(message);
    },
    [onChange, announce],
  );

  const undo = useCallback(() => {
    const last = entries.current.at(-1);
    if (!last) return;
    entries.current = entries.current.slice(0, -1);
    setDepth(entries.current.length);
    onChange(last.graph);
    announce(`Undid: ${last.message}`);
  }, [onChange, announce]);

  const undoTarget = useCallback(() => entries.current.at(-1)?.graph ?? null, []);

  return { commit, undo, undoTarget, canUndo: depth > 0 };
}
