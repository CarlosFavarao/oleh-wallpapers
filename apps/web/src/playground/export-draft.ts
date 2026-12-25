import { writePackage } from "@oleh-wallpapers/engine";
import { downloadBytes } from "@oleh-wallpapers/ui";

import { type Draft, draftEntry } from "./draft";

export type ExportFailure = { title: string; message: string };

export function exportDraft(draft: Draft): ExportFailure | null {
  const { manifest } = draft;
  const title = `Could not export ${manifest.name}`;
  if (draft.manifestErrors.length > 0) {
    return { title, message: "Fix the manifest errors, then export again." };
  }
  const written = writePackage(draftEntry(draft, draft.entry.updatedAt).pkg);
  if (!written.ok) {
    const message = written.error
      .map((error) => `${error.file ?? "package"}: ${error.message}`)
      .join(". ");
    return { title, message };
  }
  downloadBytes(written.value, `${manifest.id}-${manifest.version}.oleh`);
  return null;
}
