import { type Graph, parseGraph, parseManifest, validateGraph } from "@oleh-wallpapers/engine";
import { StrictMode, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { NodeEditor } from "../src/node-editor";
import { ERROR_GRAPH, SPEC_EXAMPLE_GRAPH, SPRITE_GRAPH } from "../src/node-editor/sample-graphs";
import { Button } from "../src/primitives";
import { defaultTheme, ThemeProvider } from "../src/theme";
import styles from "./node-editor.module.css";

function graphOf(json: unknown): Graph {
  const result = parseGraph(json);
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
}

const manifestResult = parseManifest({
  apiVersion: 1,
  id: "specimen",
  name: "Specimen",
  version: "1.0.0",
  author: "Specimen",
  render: { foreground: "#c8d3e0" },
  params: {
    speed: { type: "number", label: "Speed", min: 0.1, max: 3, default: 1 },
    tint: { type: "color", label: "Tint", default: "#7fd4ff" },
  },
});
if (!manifestResult.ok) throw new Error(JSON.stringify(manifestResult.error));
const manifest = manifestResult.value;

const SAMPLES = [
  { id: "example", label: "Spec example", graph: graphOf(SPEC_EXAMPLE_GRAPH) },
  { id: "errors", label: "With errors", graph: graphOf(ERROR_GRAPH) },
  { id: "sprite", label: "With sprite", graph: graphOf(SPRITE_GRAPH) },
] as const;

const WIDTHS = [
  { id: "wide", label: "Wide panel", width: 960 },
  { id: "narrow", label: "Narrow panel", width: 480 },
] as const;

function Specimen() {
  const [sample, setSample] = useState<(typeof SAMPLES)[number]["id"]>("example");
  const [width, setWidth] = useState<(typeof WIDTHS)[number]["id"]>("wide");
  const [graphs, setGraphs] = useState<Record<string, Graph>>(
    Object.fromEntries(SAMPLES.map((item) => [item.id, item.graph])),
  );
  const graph = graphs[sample] ?? SAMPLES[0].graph;
  const errors = useMemo(() => validateGraph(graph, manifest), [graph]);
  const size = WIDTHS.find((item) => item.id === width)?.width ?? 960;

  return (
    <main className={styles.page}>
      <div className={styles.actions}>
        {SAMPLES.map((item) => (
          <Button
            key={item.id}
            variant={item.id === sample ? "primary" : "default"}
            aria-pressed={item.id === sample}
            onClick={() => setSample(item.id)}
          >
            {item.label}
          </Button>
        ))}
        {WIDTHS.map((item) => (
          <Button
            key={item.id}
            variant={item.id === width ? "primary" : "default"}
            aria-pressed={item.id === width}
            onClick={() => setWidth(item.id)}
          >
            {item.label}
          </Button>
        ))}
      </div>
      <div className={styles.panel} style={{ maxWidth: size }}>
        <NodeEditor
          key={sample}
          graph={graph}
          manifest={manifest}
          errors={errors}
          onChange={(next) => setGraphs((current) => ({ ...current, [sample]: next }))}
        />
      </div>
      <p className={styles.errors}>
        {errors.length === 0 ? "No errors" : errors.map((error) => error.message).join(" | ")}
      </p>
    </main>
  );
}

const container = document.getElementById("root");
if (!container) throw new Error("missing #root");

createRoot(container).render(
  <StrictMode>
    <ThemeProvider theme={defaultTheme}>
      <Specimen />
    </ThemeProvider>
  </StrictMode>,
);
