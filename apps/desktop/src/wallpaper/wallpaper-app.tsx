import {
  Preview,
  type PreviewProblemReport,
  type PreviewStatus,
} from "@oleh-wallpapers/ui/preview";
import { useEffect, useRef, useState } from "react";
import { BLANK, type Log, type Shown, startActiveSync } from "./active-sync";
import type { StoppedReport, WallpaperBridge } from "./bridge";

type Running = Extract<Shown, { kind: "running" }>;

function RunningWallpaper({
  running,
  reportStopped,
  log,
}: {
  running: Running;
  reportStopped: (report: StoppedReport) => Promise<void>;
  log: Log;
}) {
  const lastProblem = useRef<string | null>(null);
  const reported = useRef(false);
  const { id, pkg } = running;

  const onProblem = (problem: PreviewProblemReport | null) => {
    lastProblem.current = problem?.message ?? null;
    if (problem) log(`[wallpaper] ${id}:`, problem.message);
  };

  const onStatus = (status: PreviewStatus) => {
    if (status.state !== "stopped" || reported.current) return;
    reported.current = true;
    reportStopped({ id, message: lastProblem.current }).catch((error: unknown) =>
      log("[wallpaper] could not report the stop:", error),
    );
  };

  return (
    <Preview
      manifest={pkg.manifest}
      code={pkg.code}
      {...(pkg.sprites && { sprites: pkg.sprites })}
      params={running.params}
      playback="playing"
      errorOverlay="hidden"
      onProblem={onProblem}
      onStatus={onStatus}
    />
  );
}

export function WallpaperApp({
  bridge,
  log = console.error,
}: {
  bridge: WallpaperBridge;
  log?: Log;
}) {
  const [shown, setShown] = useState<Shown>(BLANK);

  useEffect(() => startActiveSync(bridge, setShown, log), [bridge, log]);

  if (shown.kind === "blank") return null;
  return (
    <RunningWallpaper
      key={`${shown.id}@${shown.updatedAt}`}
      running={shown}
      reportStopped={bridge.reportStopped}
      log={log}
    />
  );
}
