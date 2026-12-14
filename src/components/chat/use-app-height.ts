"use client";

import { useEffect } from "react";

/**
 * Keeps the app exactly as tall as the visible area, so the composer stays
 * above the on-screen keyboard. Android Chrome already shrinks `dvh` (see
 * `interactiveWidget` in the layout); iOS Safari does not, but reports the
 * keyboard through visualViewport.
 */
export function useAppHeight() {
  useEffect(() => {
    const vv = window.visualViewport;
    // Touch screens only: on a desktop, pinch zoom also changes the visual viewport.
    if (!vv || !window.matchMedia("(pointer: coarse)").matches) return;
    const root = document.documentElement;
    const apply = () => {
      root.style.setProperty("--app-h", `${Math.round(vv.height)}px`);
      // iOS scrolls the page to reveal the focused field; the frame already fits.
      if (window.scrollY !== 0) window.scrollTo(0, 0);
    };
    apply();
    vv.addEventListener("resize", apply);
    return () => {
      vv.removeEventListener("resize", apply);
      root.style.removeProperty("--app-h");
    };
  }, []);
}
