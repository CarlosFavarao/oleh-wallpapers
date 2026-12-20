import { GlyphRenderer, WallpaperHost } from "@oleh-wallpapers/engine";
import { useEffect, useReducer, useRef, useState } from "react";
import type { CatalogEntry } from "./catalog";
import { INITIAL_OUTPUT, outputReducer } from "./output-state";

export type Playback = "playing" | "paused";

type WallpaperStageProps = {
  entry: CatalogEntry;
  playback: Playback;
};

export function WallpaperStage({ entry, playback }: WallpaperStageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [host, setHost] = useState<WallpaperHost | null>(null);
  const [output, dispatch] = useReducer(outputReducer, INITIAL_OUTPUT);
  const [speeds, setSpeeds] = useState<Record<string, number>>({});

  const { manifest, code } = entry;
  const speedSpec = manifest.params.speed;
  const speed = speeds[manifest.id] ?? (speedSpec?.type === "number" ? speedSpec.default : 1);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    dispatch({ type: "reset" });

    let renderer: GlyphRenderer;
    try {
      renderer = new GlyphRenderer(canvas);
    } catch (error) {
      dispatch({ type: "failed", message: error instanceof Error ? error.message : String(error) });
      return;
    }

    const resize = (width: number, height: number) =>
      renderer.resize({
        width,
        height,
        devicePixelRatio: window.devicePixelRatio,
        render: manifest.render,
      });

    const ratio = window.devicePixelRatio;
    const layout = resize(canvas.clientWidth * ratio, canvas.clientHeight * ratio);
    dispatch({ type: "grid", cols: layout.cols, rows: layout.rows });

    const nextHost = new WallpaperHost({
      manifest,
      code,
      shape: layout,
      overrides: {},
      onFrame: (buffers) => {
        renderer.draw(buffers);
        dispatch({ type: "frame" });
      },
      onError: (error) => dispatch({ type: "error", error }),
      onWarning: (message) => dispatch({ type: "warning", message }),
      onStopped: (reason) => dispatch({ type: "stopped", reason }),
    });

    const observer = new ResizeObserver(([resized]) => {
      if (!resized) return;
      const scale = window.devicePixelRatio;
      const next = resize(resized.contentRect.width * scale, resized.contentRect.height * scale);
      nextHost.resize(next);
      dispatch({ type: "grid", cols: next.cols, rows: next.rows });
    });
    observer.observe(canvas);
    setHost(nextHost);

    return () => {
      observer.disconnect();
      nextHost.dispose();
      renderer.dispose();
      setHost(null);
    };
  }, [manifest, code]);

  useEffect(() => {
    host?.setParams({ speed });
  }, [host, speed]);

  useEffect(() => {
    if (playback === "paused") host?.pause();
    else host?.resume();
  }, [host, playback]);

  const { grid, frames, notes, stopped } = output;

  return (
    <>
      <canvas
        ref={canvasRef}
        style={{ position: "fixed", inset: 0, width: "100%", height: "100%", display: "block" }}
      />
      {speedSpec?.type === "number" && (
        <label style={{ position: "fixed", top: 8, right: 8, background: "#000", color: "#fff" }}>
          {speedSpec.label} {speed.toFixed(1)}
          <input
            type="range"
            min={speedSpec.min}
            max={speedSpec.max}
            step={speedSpec.step ?? 0.1}
            value={speed}
            onChange={(event) =>
              setSpeeds((current) => ({ ...current, [manifest.id]: event.target.valueAsNumber }))
            }
          />
        </label>
      )}
      <output
        data-frames={frames}
        data-state={stopped === null ? "running" : "stopped"}
        style={{
          position: "fixed",
          bottom: 8,
          left: 8,
          background: "#000",
          color: "#fff",
          font: "12px monospace",
          whiteSpace: "pre-line",
        }}
      >
        {grid ? `${grid.cols} × ${grid.rows}` : "no grid"} · frames {frames}
        {stopped !== null && `\nstopped: ${stopped}`}
        {notes.map((note, index) => `\n${index}: ${note}`)}
      </output>
    </>
  );
}
