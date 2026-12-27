import { writePackage } from "@oleh-wallpapers/engine";
import {
  decodePreviewUrl,
  downloadBytes,
  type PreviewDecoder,
  type ThumbnailUrlFor,
} from "@oleh-wallpapers/ui";

import { type Draft, draftEntry } from "./draft";

export type ExportFailure = { title: string; message: string };

export type ExportOptions = {
  thumbnailUrlFor?: ThumbnailUrlFor;
  decode?: PreviewDecoder;
};

export async function exportDraft(
  draft: Draft,
  { thumbnailUrlFor, decode = decodePreviewUrl }: ExportOptions = {},
): Promise<ExportFailure | null> {
  const { manifest } = draft;
  const title = `Could not export ${manifest.name}`;
  if (draft.manifestErrors.length > 0) {
    return { title, message: "Fix the manifest errors, then export again." };
  }
  const entry = draftEntry(draft, draft.entry.updatedAt);
  const url = entry.pkg.preview ? undefined : thumbnailUrlFor?.(entry);
  const preview = url ? await decode(url) : undefined;
  const written = writePackage(preview ? { ...entry.pkg, preview } : entry.pkg);
  if (!written.ok) {
    const message = written.error
      .map((error) => `${error.file ?? "package"}: ${error.message}`)
      .join(". ");
    return { title, message };
  }
  downloadBytes(written.value, `${manifest.id}-${manifest.version}.oleh`);
  return null;
}
