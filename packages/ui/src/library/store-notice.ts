import type { LibraryStoreError } from "../library-store";

export type LibraryNotice = { title: string; message: string };

const ADVICE: Record<LibraryStoreError["kind"], { title: string; advice: string }> = {
  unavailable: {
    title: "Library unavailable",
    advice: "Check that your browser allows site storage, then reload the page.",
  },
  quota: {
    title: "Library is full",
    advice: "Remove a wallpaper you no longer need, then try again.",
  },
  corrupt: {
    title: "Library data is damaged",
    advice: "Export what you can, then clear this site's storage and reload.",
  },
};

export function storeNotice(error: LibraryStoreError): LibraryNotice {
  const { title, advice } = ADVICE[error.kind];
  return { title, message: `${error.message} ${advice}` };
}
