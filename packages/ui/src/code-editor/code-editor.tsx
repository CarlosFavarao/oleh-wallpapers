import type { Manifest } from "@oleh-wallpapers/engine";
import { useEffect, useRef, useState } from "react";
import {
  type EditorHandle,
  type EditorMarker,
  EditorSurface,
  type RevealRequest,
} from "./editor-surface";
import { WALLPAPER_API_TYPES } from "./wallpaper-api-types";
import { attachWallpaperTypes, type WallpaperTypes } from "./wallpaper-types";

export type { EditorMarker } from "./editor-surface";

export type CodeEditorProps = {
  value: string;
  onChange: (value: string) => void;
  manifest: Manifest | null;
  markers: readonly EditorMarker[];
  revealLine?: RevealRequest | undefined;
  label: string;
  readOnly?: boolean;
};

export function CodeEditor({
  value,
  onChange,
  manifest,
  markers,
  revealLine,
  label,
  readOnly = false,
}: CodeEditorProps) {
  const [handle, setHandle] = useState<EditorHandle | null>(null);
  const types = useRef<WallpaperTypes | null>(null);
  const latestManifest = useRef(manifest);
  latestManifest.current = manifest;

  useEffect(() => {
    if (!handle) return;
    const attached = attachWallpaperTypes(
      handle.runtime,
      handle.model,
      WALLPAPER_API_TYPES,
      latestManifest.current,
    );
    types.current = attached;
    return () => {
      attached.dispose();
      types.current = null;
    };
  }, [handle]);

  useEffect(() => {
    if (handle) types.current?.setManifest(manifest);
  }, [handle, manifest]);

  return (
    <EditorSurface
      language="wallpaper-js"
      value={value}
      onChange={onChange}
      label={label}
      markers={markers}
      revealLine={revealLine}
      readOnly={readOnly}
      onReady={setHandle}
    />
  );
}
