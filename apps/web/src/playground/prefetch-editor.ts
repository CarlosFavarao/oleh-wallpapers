import type { StatusStore } from "./status-store";

export const EDITOR_ASSETS_META = "oleh-editor-assets";

export function editorAssetHrefs(doc: Document): string[] {
  const meta = doc.querySelector<HTMLMetaElement>(`meta[name="${EDITOR_ASSETS_META}"]`);
  return meta?.content.split(" ").filter(Boolean) ?? [];
}

export function insertPrefetchLinks(doc: Document) {
  for (const href of editorAssetHrefs(doc)) {
    const link = doc.createElement("link");
    link.rel = "prefetch";
    link.href = href;
    if (href.endsWith(".js")) link.crossOrigin = "anonymous";
    doc.head.append(link);
  }
}

export function prefetchAfterFirstFrame(store: StatusStore, prefetch: () => void): () => void {
  const unsubscribe = store.subscribe(() => {
    if (store.get()?.state !== "running") return;
    unsubscribe();
    prefetch();
  });
  return unsubscribe;
}
