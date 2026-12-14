"use client";

import { useSyncExternalStore } from "react";

/** Phone layout: one pane at a time (room list, or one room). Matches Tailwind's `max-md`. */
export const MOBILE_QUERY = "(max-width: 767px)";

export function useMedia(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export const useIsMobile = () => useMedia(MOBILE_QUERY);
/** A finger, not a mouse: no hover, long press instead of right click. */
export const useCoarsePointer = () => useMedia("(pointer: coarse)");

export const isMobileNow = () => typeof window !== "undefined" && window.matchMedia(MOBILE_QUERY).matches;
export const isCoarseNow = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
