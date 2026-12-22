import type { Manifest } from "@oleh-wallpapers/engine";
import { Button, Preview, type PreviewProps, type PreviewStatus } from "@oleh-wallpapers/ui";
import type { ReactNode } from "react";
import styles from "./gallery.module.css";
import { type StatusStore, useStatus } from "./status-store";
import { wallpaperMode } from "./wallpaper-mode";

const STATE_LABEL: Record<PreviewStatus["state"], string> = {
  running: "live",
  paused: "paused",
  loading: "loading",
  stopped: "stopped",
};

export type GalleryProps = {
  manifest: Manifest;
  code: string;
  editingCopy: boolean;
  preview: Pick<PreviewProps, "manifest" | "code" | "params" | "onGoToLine">;
  playback: "playing" | "paused";
  onPlaybackChange: (playback: "playing" | "paused") => void;
  statusStore: StatusStore;
  actions: ReactNode;
};

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.fact}>
      <dt className={styles.factLabel}>{label}</dt>
      <dd className={styles.factValue}>{value}</dd>
    </div>
  );
}

function Label({
  manifest,
  code,
  playback,
  onPlaybackChange,
  statusStore,
}: Pick<GalleryProps, "manifest" | "code" | "playback" | "onPlaybackChange" | "statusStore">) {
  const status = useStatus(statusStore);
  const grid = status && status.cols > 0 ? `${status.cols} × ${status.rows}` : "—";
  const live = status?.state === "running";

  return (
    <footer data-part="gallery-label" className={styles.label}>
      <p className={styles.labelName}>{manifest.name}</p>
      <dl className={styles.facts}>
        <Fact label="Author" value={manifest.author} />
        <Fact label="Mode" value={wallpaperMode(code) ?? "—"} />
        <Fact label="Grid" value={grid} />
        <Fact label="Target" value={`${manifest.render.fps} fps`} />
      </dl>
      <div className={styles.status}>
        <span data-part="live-indicator" data-live={live} className={styles.indicator}>
          {status ? STATE_LABEL[status.state] : "loading"}
          {live ? <span className={styles.fps}>{status.fps} fps</span> : null}
        </span>
        <Button onClick={() => onPlaybackChange(playback === "playing" ? "paused" : "playing")}>
          {playback === "playing" ? "Pause" : "Play"}
        </Button>
      </div>
    </footer>
  );
}

export function Gallery(props: GalleryProps) {
  const { manifest, preview } = props;
  return (
    <main data-part="gallery" className={styles.gallery}>
      <header className={styles.header}>
        <div className={styles.titleBlock}>
          <h1 className={styles.title}>{manifest.name}</h1>
          <span className={styles.version}>v{manifest.version}</span>
          {props.editingCopy ? (
            <span className={styles.copyNote}>Editing your copy of the example</span>
          ) : null}
        </div>
        <div className={styles.actions}>{props.actions}</div>
      </header>
      <div className={styles.stageArea}>
        <div data-part="stage" className={styles.stage}>
          <Preview
            manifest={preview.manifest}
            code={preview.code}
            params={preview.params}
            playback={props.playback}
            onStatus={props.statusStore.set}
            {...(preview.onGoToLine ? { onGoToLine: preview.onGoToLine } : {})}
          />
        </div>
      </div>
      <Label
        manifest={manifest}
        code={props.code}
        playback={props.playback}
        onPlaybackChange={props.onPlaybackChange}
        statusStore={props.statusStore}
      />
    </main>
  );
}
