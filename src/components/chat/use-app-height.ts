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
      // Keyboard up (iOS keeps the layout height and shrinks only the visual one):
      // the home-indicator gap under the composer is not needed then.
      root.classList.toggle("kb-open", vv.height < window.innerHeight - 120);
      // iOS scrolls the page to reveal the focused field; the frame already fits.
      if (window.scrollY !== 0) window.scrollTo(0, 0);
    };
    // iOS does not always fire a last resize once the keyboard has gone (a field
    // losing focus without a tap on it), which left the app short with the
    // composer floating halfway up. Measure again after the keyboard animation.
    let timers: number[] = [];
    const settle = () => {
      timers.forEach(clearTimeout);
      timers = [100, 350, 700].map((ms) => window.setTimeout(apply, ms));
    };
    apply();
    vv.addEventListener("resize", apply);
    window.addEventListener("resize", apply);
    document.addEventListener("focusout", settle);
    document.addEventListener("focusin", settle);
    return () => {
      timers.forEach(clearTimeout);
      vv.removeEventListener("resize", apply);
      window.removeEventListener("resize", apply);
      document.removeEventListener("focusout", settle);
      document.removeEventListener("focusin", settle);
      root.style.removeProperty("--app-h");
      root.classList.remove("kb-open");
    };
  }, []);
}
