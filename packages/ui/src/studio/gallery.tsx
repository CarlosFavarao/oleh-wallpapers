import type { Manifest } from "@oleh-wallpapers/engine";
import type { ReactNode, Ref } from "react";
import { Preview, type PreviewProps, type PreviewStatus } from "../preview";
import { Button } from "../primitives";
import styles from "./gallery.module.css";
import { useGpuWarm } from "./gpu-warmup";
import type { GalleryInert } from "./page-layers";
import { type StatusStore, useStatus } from "./status-store";
import type { FullscreenMode } from "./use-fullscreen";
import { wallpaperMode } from "./wallpaper-mode";

const STATE_LABEL: Record<PreviewStatus["state"], string> = {
  running: "Live",
  paused: "Paused",
  loading: "Loading…",
  stopped: "Stopped",
};

export type GalleryProps = {
  manifest: Manifest;
  code: string;
  editingCopy: boolean;
  preview: Pick<
    PreviewProps,
    "manifest" | "code" | "sprites" | "params" | "onGoToLine" | "onProblem"
  >;
  previewKey: number;
  onRestart: () => void;
  playback: "playing" | "paused";
  onPlaybackChange: (playback: "playing" | "paused") => void;
  statusStore: StatusStore;
  actions: ReactNode;
  stageRef: Ref<HTMLDivElement>;
  stageMode: FullscreenMode;
  inert: GalleryInert;
};

function Fact({
  label,
  value,
  valueClassName = styles.factValue,
}: {
  label: string;
  value: string;
  valueClassName?: string | undefined;
}) {
  return (
    <div className={styles.fact}>
      <dt className={styles.factLabel}>{label}</dt>
      <dd className={valueClassName}>{value}</dd>
    </div>
  );
}

function Label({
  inert,
  manifest,
  code,
  playback,
  onPlaybackChange,
  statusStore,
  onRestart,
}: Pick<
  GalleryProps,
  "manifest" | "code" | "playback" | "onPlaybackChange" | "statusStore" | "onRestart"
> & { inert: boolean }) {
  const status = useStatus(statusStore);
  const grid = status && status.cols > 0 ? `${status.cols} × ${status.rows}` : "—";
  const live = status?.state === "running";

  return (
    <footer data-part="gallery-label" inert={inert} className={styles.label}>
      <p className={styles.labelName}>{manifest.name}</p>
      <dl className={styles.facts}>
        <Fact label="Author" value={manifest.author} />
        <Fact label="Mode" value={wallpaperMode(code) ?? "—"} />
        <Fact label="Grid" value={grid} valueClassName={styles.gridValue} />
        <Fact label="Target" value={`${manifest.render.fps} fps`} />
      </dl>
      <div className={styles.status}>
        <span data-part="live-indicator" data-live={live} className={styles.indicator}>
          {status ? STATE_LABEL[status.state] : STATE_LABEL.loading}
          {live ? <span className={styles.fps}>{status.fps} fps</span> : null}
        </span>
        {status?.state === "stopped" ? (
          <Button onClick={onRestart}>Restart</Button>
        ) : (
          <Button onClick={() => onPlaybackChange(playback === "playing" ? "paused" : "playing")}>
            {playback === "playing" ? "Pause" : "Play"}
          </Button>
        )}
      </div>
    </footer>
  );
}

export function Gallery(props: GalleryProps) {
  const { manifest, preview, stageRef, stageMode } = props;
  const gpuWarm = useGpuWarm();
  return (
    <main data-part="gallery" inert={props.inert === "page"} className={styles.gallery}>
      <header inert={props.inert !== "none"} className={styles.header}>
        <div className={styles.titleBlock}>
          <h1 className={styles.title}>{manifest.name}</h1>
          <span translate="no" className={styles.version}>
            v{manifest.version}
          </span>
          {props.editingCopy ? (
            <span className={styles.copyNote}>Editing your copy of the example</span>
          ) : null}
        </div>
        <div className={styles.actions}>{props.actions}</div>
      </header>
      <div className={styles.stageArea}>
        <div
          ref={stageRef}
          data-part="stage"
          data-fullscreen={stageMode}
          tabIndex={-1}
          className={styles.stage}
        >
          {gpuWarm ? (
            <Preview
              key={props.previewKey}
              manifest={preview.manifest}
              code={preview.code}
              {...(preview.sprites ? { sprites: preview.sprites } : {})}
              params={preview.params}
              playback={props.playback}
              onStatus={props.statusStore.set}
              {...(preview.onGoToLine ? { onGoToLine: preview.onGoToLine } : {})}
              {...(preview.onProblem ? { onProblem: preview.onProblem } : {})}
            />
          ) : (
            <div data-part="preview-pending" className={styles.pendingFrame} />
          )}
        </div>
      </div>
      <Label
        manifest={manifest}
        code={props.code}
        playback={props.playback}
        onPlaybackChange={props.onPlaybackChange}
        statusStore={props.statusStore}
        onRestart={props.onRestart}
        inert={props.inert !== "none"}
      />
    </main>
  );
}
