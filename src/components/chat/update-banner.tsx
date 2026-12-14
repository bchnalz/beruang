"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { RefreshCw, X } from "lucide-react";

const BUILT = process.env.NEXT_PUBLIC_BUILD_ID ?? "";
const EVERY_MS = 5 * 60 * 1000;

/** True once a newer deployment is live than the one this page was loaded from. */
export function useUpdateCheck() {
  const [outdated, setOutdated] = useState(false);
  useEffect(() => {
    if (!BUILT) return; // development: nothing to compare
    let stop = false;
    const check = async () => {
      if (stop || document.visibilityState !== "visible") return;
      try {
        const r = await fetch(`/api/version?t=${Date.now()}`, { cache: "no-store" });
        if (!r.ok) return;
        const { buildId } = (await r.json()) as { buildId?: string };
        if (buildId && buildId !== BUILT) setOutdated(true);
      } catch {}
    };
    // Installed apps are mostly resumed, not reloaded: check whenever the app comes back too.
    const onVis = () => void check();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("online", onVis);
    window.addEventListener("focus", onVis);
    const t = setInterval(check, EVERY_MS);
    void check();
    return () => {
      stop = true;
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("online", onVis);
      window.removeEventListener("focus", onVis);
    };
  }, []);
  return outdated;
}

/** "A new version is out" bar with a reload button, at the top of the screen. */
export function UpdateBanner() {
  const outdated = useUpdateCheck();
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const reload = async () => {
    setBusy(true);
    try {
      // Fetch the newest service worker too, so the installed app runs the new one.
      const reg = await navigator.serviceWorker?.getRegistration("/");
      await reg?.update();
    } catch {}
    window.location.reload();
  };
  return (
    <AnimatePresence>
      {outdated && !hidden && (
        <motion.div
          role="status"
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8, transition: { duration: 0.15 } }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-x-3 top-[calc(env(safe-area-inset-top)+10px)] z-[70] mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-night py-2.5 pl-4 pr-2 text-cream shadow-[0_12px_32px_-10px_rgba(45,36,54,0.6)] md:top-4 md:w-fit"
        >
          <RefreshCw className="size-5 shrink-0 text-apricot" aria-hidden />
          <p className="min-w-0 flex-1 text-[14px] leading-snug">
            <span className="block font-semibold">Versi baru Beruang tersedia</span>
            <span className="block text-[12px] text-cream/75">Muat ulang untuk memakai pembaruan.</span>
          </p>
          <button
            onClick={reload}
            disabled={busy}
            className="h-9 shrink-0 rounded-full bg-apricot px-4 text-[14px] font-bold text-night transition-transform active:scale-95 disabled:opacity-70"
          >
            {busy ? "Memuat…" : "Muat ulang"}
          </button>
          <button onClick={() => setHidden(true)} aria-label="Nanti saja" className="grid size-8 shrink-0 place-items-center rounded-full text-cream/70">
            <X className="size-4" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
