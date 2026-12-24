import { type LibraryStoreError, storeNotice } from "@oleh-wallpapers/ui";
import type { PlaygroundNotice } from "./notice-list";

export function storeErrorNotice(
  error: LibraryStoreError,
  onDismiss: () => void,
): PlaygroundNotice {
  return { key: "store", title: "Could not save", message: storeNotice(error).message, onDismiss };
}
