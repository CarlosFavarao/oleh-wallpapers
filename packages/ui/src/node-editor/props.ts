import type { Graph, GraphError, Manifest, Sprite } from "@oleh-wallpapers/engine";
import type { ReactNode } from "react";

export type NodeEditorProps = {
  readonly graph: Graph;
  readonly manifest: Manifest;
  readonly errors: readonly GraphError[];
  readonly sprites?: readonly Sprite[];
  readonly onChange: (graph: Graph) => void;
  readonly footer?: ReactNode;
};
