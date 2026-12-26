import { GlyphRenderer, type Manifest, type Sprite, WallpaperHost } from "@oleh-wallpapers/engine";
import { useEffect, useReducer, useRef, useState } from "react";
import { Callout } from "../primitives";
import styles from "./preview.module.css";
import { describeProblem, INITIAL_OUTPUT, previewReducer } from "./preview-state";

export type PreviewStatus = {
  readonly state: "loading" | "running" | "paused" | "stopped";
  readonly cols: number;
  readonly rows: number;
  readonly fps: number;
};

export type PreviewProblemReport = { message: string; line: number | null };

export type PreviewProps = {
  manifest: Manifest;
  code: string;
  sprites?: readonly Sprite[];
  params: Record<string, unknown>;
  playback: "playing" | "paused";
  onStatus?: (status: PreviewStatus) => void;
  onGoToLine?: (line: number) => void;
  onProblem?: (problem: PreviewProblemReport | null) => void;
};

const STATUS_INTERVAL_MS = 500;

export function Preview({
  manifest,
  code,
  sprites,
  params,
  playback,
  onStatus,
  onGoToLine,
  onProblem,
}: PreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [host, setHost] = useState<WallpaperHost | null>(null);
  const [output, dispatch] = useReducer(previewReducer, INITIAL_OUTPUT);
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const gridRef = useRef({ cols: 0, rows: 0 });
  const framesRef = useRef(0);
  const onStatusRef = useRef(onStatus);
  onStatusRef.current = onStatus;
  const onProblemRef = useRef(onProblem);
  onProblemRef.current = onProblem;

  const stopped = output.problem?.kind === "stopped" || output.problem?.kind === "renderer-failed";
  const state: PreviewStatus["state"] = stopped
    ? "stopped"
    : playback === "paused"
      ? "paused"
      : output.drawn
        ? "running"
        : "loading";
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    dispatch({ type: "reset" });
    framesRef.current = 0;

    let renderer: GlyphRenderer | null = null;
    let nextHost: WallpaperHost | null = null;
    let observer: ResizeObserver | null = null;
    try {
      const created = new GlyphRenderer(canvas);
      renderer = created;
      const resize = (width: number, height: number) =>
        created.resize({
          width,
          height,
          devicePixelRatio: window.devicePixelRatio,
          render: manifest.render,
        });

      const ratio = window.devicePixelRatio;
      const layout = resize(canvas.clientWidth * ratio, canvas.clientHeight * ratio);
      gridRef.current = { cols: layout.cols, rows: layout.rows };

      const createdHost = new WallpaperHost({
        manifest,
        code,
        ...(sprites && { sprites }),
        shape: layout,
        overrides: paramsRef.current,
        onFrame: (buffers) => {
          created.draw(buffers);
          framesRef.current += 1;
          dispatch({ type: "frame" });
        },
        onError: (error) => dispatch({ type: "error", error }),
        onWarning: () => {},
        onStopped: (reason) => dispatch({ type: "stopped", reason }),
      });
      nextHost = createdHost;

      observer = new ResizeObserver(([resized]) => {
        if (!resized) return;
        const scale = window.devicePixelRatio;
        const next = resize(resized.contentRect.width * scale, resized.contentRect.height * scale);
        createdHost.resize(next);
        gridRef.current = { cols: next.cols, rows: next.rows };
      });
      observer.observe(canvas);
    } catch (error) {
      observer?.disconnect();
      nextHost?.dispose();
      renderer?.dispose();
      const message = error instanceof Error ? error.message : String(error);
      dispatch({ type: "renderer-failed", message });
      return;
    }
    setHost(nextHost);

    return () => {
      observer?.disconnect();
      nextHost?.dispose();
      renderer?.dispose();
      setHost(null);
    };
  }, [manifest, code, sprites]);

  useEffect(() => {
    host?.setParams(params);
  }, [host, params]);

  useEffect(() => {
    if (playback === "paused") host?.pause();
    else host?.resume();
  }, [host, playback]);

  useEffect(() => {
    let lastTick = performance.now();
    let lastFrames = framesRef.current;
    const timer = setInterval(() => {
      const now = performance.now();
      const frames = framesRef.current;
      const elapsedSeconds = (now - lastTick) / 1000;
      const fps = frames >= lastFrames ? Math.round((frames - lastFrames) / elapsedSeconds) : 0;
      lastTick = now;
      lastFrames = frames;
      const next: PreviewStatus = { state: stateRef.current, ...gridRef.current, fps };
      onStatusRef.current?.(next);
    }, STATUS_INTERVAL_MS);
    return () => clearInterval(timer);
  }, []);

  const problem = output.problem ? describeProblem(output.problem) : null;
  const goToLine = problem?.line ?? null;
  const problemMessage = problem?.message ?? null;

  useEffect(() => {
    onProblemRef.current?.(
      problemMessage === null ? null : { message: problemMessage, line: goToLine },
    );
  }, [problemMessage, goToLine]);

  const message =
    problem && goToLine !== null && !onGoToLine
      ? `${problem.message} (line ${goToLine})`
      : (problem?.message ?? "");
  const action =
    goToLine !== null && onGoToLine
      ? { label: `Go to line ${goToLine}`, onClick: () => onGoToLine(goToLine) }
      : null;

  return (
    <div data-part="preview-frame" data-state={state} className={styles.frame}>
      <canvas ref={canvasRef} role="img" aria-label={manifest.name} className={styles.canvas} />
      {problem ? (
        <div data-part="preview-overlay" className={styles.overlay}>
          <Callout
            tone="danger"
            title={problem.title}
            message={message}
            {...(action ? { action } : {})}
          />
        </div>
      ) : null}
    </div>
  );
}
