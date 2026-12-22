import { useSyncExternalStore } from "react";

export const COMPACT_QUERY = "(max-width: 1099px)";
export const NARROW_QUERY = "(max-width: 719px)";

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", notify);
      return () => list.removeEventListener("change", notify);
    },
    () => window.matchMedia(query).matches,
  );
}
