import { storeNotice } from "../library";
import type { LibraryStoreError } from "../library-store";
import type { PlaygroundNotice } from "./notice-list";

export function storeErrorNotice(
  error: LibraryStoreError,
  onDismiss: () => void,
): PlaygroundNotice {
  return { key: "store", title: "Could not save", message: storeNotice(error).message, onDismiss };
}
