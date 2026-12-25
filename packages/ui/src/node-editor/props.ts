import type { Graph, GraphError, Manifest } from "@oleh-wallpapers/engine";
import type { ReactNode } from "react";

export type NodeEditorProps = {
  readonly graph: Graph;
  readonly manifest: Manifest;
  readonly errors: readonly GraphError[];
  readonly onChange: (graph: Graph) => void;
  readonly footer?: ReactNode;
};
