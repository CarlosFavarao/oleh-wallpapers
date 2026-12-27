import { createThumbnailer, type LibraryStore } from "@oleh-wallpapers/ui";
import { useEffect, useRef } from "react";
import {
  createThumbnailScheduler,
  type GeneratedThumbnail,
  type ThumbnailScheduler,
  whenBrowserIdle,
} from "./thumbnail-scheduler";

export function useThumbnails(
  store: LibraryStore,
  revision: number,
  onGenerated: (thumbnail: GeneratedThumbnail) => void,
): void {
  const scheduler = useRef<ThumbnailScheduler | null>(null);
  const scannedRevision = useRef(revision);
  const onGeneratedRef = useRef(onGenerated);
  onGeneratedRef.current = onGenerated;

  useEffect(() => {
    const created = createThumbnailScheduler({
      store,
      createThumbnailer,
      whenIdle: whenBrowserIdle,
      isVisible: () => document.visibilityState === "visible",
      onGenerated: (thumbnail) => onGeneratedRef.current(thumbnail),
    });
    const rescan = () => created.scan();
    document.addEventListener("visibilitychange", rescan);
    scheduler.current = created;
    created.scan();
    return () => {
      document.removeEventListener("visibilitychange", rescan);
      created.dispose();
      scheduler.current = null;
    };
  }, [store]);

  useEffect(() => {
    if (scannedRevision.current === revision) return;
    scannedRevision.current = revision;
    scheduler.current?.scan();
  }, [revision]);
}
