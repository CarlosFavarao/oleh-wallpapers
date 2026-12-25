import {
  type Graph,
  type GraphError,
  type Manifest,
  parseGraph,
  parseManifest,
} from "@oleh-wallpapers/engine";
import { configure, render } from "@testing-library/react";
import { useState } from "react";
import { vi } from "vitest";
import { defaultTheme, ThemeProvider } from "../theme";
import { NodeEditor } from "./node-editor";

configure({ asyncUtilTimeout: 10_000 });

export function graphOf(json: unknown): Graph {
  const result = parseGraph(json);
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
}

export function manifestOf(params: Record<string, unknown> = {}): Manifest {
  const result = parseManifest({
    apiVersion: 1,
    id: "test-wallpaper",
    name: "Test",
    version: "1.0.0",
    author: "Tester",
    params,
  });
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
}

function Harness({
  initial,
  manifest,
  errors,
  size,
  onChange,
}: {
  initial: Graph;
  manifest: Manifest;
  errors: readonly GraphError[];
  size: { width: number; height: number };
  onChange: (graph: Graph) => void;
}) {
  const [graph, setGraph] = useState(initial);
  return (
    <div data-part="editor-host" style={size}>
      <NodeEditor
        graph={graph}
        manifest={manifest}
        errors={errors}
        onChange={(next) => {
          onChange(next);
          setGraph(next);
        }}
      />
    </div>
  );
}

export function mountEditor(
  initial: Graph,
  options: {
    manifest?: Manifest;
    errors?: readonly GraphError[];
    size?: { width: number; height: number };
  } = {},
) {
  const onChange = vi.fn<(graph: Graph) => void>();
  render(
    <ThemeProvider theme={defaultTheme}>
      <Harness
        initial={initial}
        manifest={options.manifest ?? manifestOf()}
        errors={options.errors ?? []}
        size={options.size ?? { width: 960, height: 640 }}
        onChange={onChange}
      />
    </ThemeProvider>,
  );
  return {
    onChange,
    lastGraph: (): Graph => {
      const call = onChange.mock.calls.at(-1);
      if (!call) throw new Error("onChange was not called");
      return call[0];
    },
  };
}
