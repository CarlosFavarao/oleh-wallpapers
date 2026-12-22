import { type Manifest, parseManifest } from "@oleh-wallpapers/engine";
import plasmaCode from "@oleh-wallpapers/wallpapers/plasma/main.js?raw";
import plasmaManifest from "@oleh-wallpapers/wallpapers/plasma/manifest.json?raw";
import rainCode from "@oleh-wallpapers/wallpapers/rain/main.js?raw";
import rainManifest from "@oleh-wallpapers/wallpapers/rain/manifest.json?raw";
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { Preview, type PreviewStatus } from "../src/preview";
import { Button } from "../src/primitives";
import { defaultTheme, ThemeProvider } from "../src/theme";

function load(source: string): Manifest {
  const parsed = parseManifest(JSON.parse(source));
  if (!parsed.ok) throw new Error("specimen manifest should be valid");
  return parsed.value;
}

const BROKEN_CODE = `export function main(cell, ctx) {
  const row = cell.y;
  throw new Error("Bad cell at row " + row);
}
`;

const SAMPLES = {
  plasma: { label: "Plasma", manifest: load(plasmaManifest), code: plasmaCode },
  rain: { label: "Rain", manifest: load(rainManifest), code: rainCode },
  broken: { label: "Broken", manifest: load(plasmaManifest), code: BROKEN_CODE },
} as const;

type SampleId = keyof typeof SAMPLES;

function PreviewSpecimen() {
  const [sample, setSample] = useState<SampleId>("plasma");
  const [playback, setPlayback] = useState<"playing" | "paused">("playing");
  const [status, setStatus] = useState<PreviewStatus | null>(null);
  const [line, setLine] = useState<number | null>(null);
  const { manifest, code } = SAMPLES[sample];

  return (
    <div
      style={{
        boxSizing: "border-box",
        minHeight: "100vh",
        padding: "var(--space-10)",
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-6)",
      }}
    >
      <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
        {(Object.keys(SAMPLES) as SampleId[]).map((id) => (
          <Button
            key={id}
            variant={id === sample ? "primary" : "default"}
            onClick={() => setSample(id)}
          >
            {SAMPLES[id].label}
          </Button>
        ))}
        <Button onClick={() => setPlayback(playback === "playing" ? "paused" : "playing")}>
          {playback === "playing" ? "Pause" : "Play"}
        </Button>
      </div>
      <div style={{ flex: 1, minHeight: 0, maxWidth: 1100, aspectRatio: "16 / 9" }}>
        <Preview
          manifest={manifest}
          code={code}
          params={{}}
          playback={playback}
          onStatus={setStatus}
          onGoToLine={setLine}
        />
      </div>
      <p
        style={{
          margin: 0,
          font: "var(--text-sm) var(--font-mono)",
          color: "var(--color-text-muted)",
        }}
      >
        {status
          ? `${status.state} · ${status.cols} × ${status.rows} · ${status.fps} fps`
          : "loading"}
        {line === null ? "" : ` · go to line ${line}`}
      </p>
    </div>
  );
}

const container = document.getElementById("root");
if (!container) throw new Error("missing #root");

createRoot(container).render(
  <StrictMode>
    <ThemeProvider theme={defaultTheme}>
      <PreviewSpecimen />
    </ThemeProvider>
  </StrictMode>,
);
