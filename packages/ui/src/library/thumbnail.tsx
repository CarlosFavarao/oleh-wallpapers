import { type CSSProperties, useEffect, useRef, useState } from "react";
import type { LibraryEntry } from "../library-store";
import { textThumbnailCells } from "./text-thumbnail";
import styles from "./thumbnail.module.css";

export type ThumbnailProps = { entry: LibraryEntry; size: number };

function PreviewImage({ preview, size }: { preview: Uint8Array<ArrayBuffer>; size: number }) {
  const bytes = useRef(preview);
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    const objectUrl = URL.createObjectURL(new Blob([bytes.current], { type: "image/webp" }));
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, []);

  return url ? <img className={styles.image} src={url} width={size} height={size} alt="" /> : null;
}

export function Thumbnail({ entry, size }: ThumbnailProps) {
  const { pkg } = entry;
  const { id, render } = pkg.manifest;
  const frame: CSSProperties = {
    width: size,
    height: size,
    "--thumb-size": `${size}px`,
  } as CSSProperties;

  if (pkg.preview) {
    return (
      <div data-part="thumbnail" className={styles.frame} style={frame}>
        <PreviewImage key={`${entry.id}:${entry.updatedAt}`} preview={pkg.preview} size={size} />
      </div>
    );
  }

  return (
    <div
      data-part="thumbnail"
      data-kind="text"
      aria-hidden="true"
      className={`${styles.frame} ${styles.text}`}
      style={{ ...frame, background: render.background, color: render.foreground }}
    >
      {textThumbnailCells(id).map(({ key, char }) => (
        <span key={key} className={styles.cell}>
          {char}
        </span>
      ))}
    </div>
  );
}
