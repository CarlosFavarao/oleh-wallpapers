import type { Manifest, Sprite } from "@oleh-wallpapers/engine";
import { useEffect, useMemo, useState } from "react";
import { createDebouncer } from "./debounce";
import type { Draft } from "./draft";

export const PREVIEW_DELAY_MS = 400;

export type PreviewSource = {
  readonly session: number;
  readonly manifest: Manifest;
  readonly code: string;
  readonly sprites: readonly Sprite[];
};

function runtimeKey(manifest: Manifest): string {
  const { id, name, version, author, description, license, ...rest } = manifest;
  return JSON.stringify(rest);
}

function samePreview(a: PreviewSource, b: PreviewSource): boolean {
  return (
    a.code === b.code &&
    a.sprites === b.sprites &&
    runtimeKey(a.manifest) === runtimeKey(b.manifest)
  );
}

export function usePreviewSource(draft: Draft, session: number): PreviewSource {
  const live = useMemo<PreviewSource>(
    () => ({ session, manifest: draft.manifest, code: draft.code, sprites: draft.sprites }),
    [session, draft.manifest, draft.code, draft.sprites],
  );
  const [settled, setSettled] = useState(live);

  const settledSession = settled.session;
  useEffect(() => {
    if (settledSession !== live.session) {
      setSettled(live);
      return;
    }
    const debouncer = createDebouncer<PreviewSource>(PREVIEW_DELAY_MS, (next) =>
      setSettled((previous) =>
        previous.session === next.session && samePreview(previous, next) ? previous : next,
      ),
    );
    debouncer.schedule(live);
    return debouncer.cancel;
  }, [live, settledSession]);

  return settled.session === live.session ? settled : live;
}
