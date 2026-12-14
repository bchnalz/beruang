"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";

const DISMISS_KEY = "beruang:install-dismissed";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
declare global {
  interface Window {
    __beruangInstall?: InstallEvent;
  }
}

/**
 * Phone only: offer to put Beruang on the home screen. Chrome/Android gets a
 * real install button (the event is caught early in the layout); iPhone
 * Safari has no such event, so it gets the two taps to do it by hand.
 */
export function InstallHint() {
  const [mode, setMode] = useState<"prompt" | "ios" | null>(null);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone || localStorage.getItem(DISMISS_KEY)) return;
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    // Read once after mount; the event may have fired before React started.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (window.__beruangInstall) setMode("prompt");
    else if (ios) setMode("ios");
    const onPrompt = (e: Event) => {
      e.preventDefault();
      window.__beruangInstall = e as InstallEvent;
      setMode("prompt");
    };
    const onInstalled = () => setMode(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!mode) return null;
  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, "1");
    setMode(null);
  };

  return (
    <div className="mx-3 mb-1 mt-1 flex items-center gap-3 rounded-xl bg-paper px-3 py-2.5 md:hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="" width={36} height={36} className="size-9 rounded-lg" />
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-semibold text-ink">Pasang di layar utama</p>
        {mode === "ios" ? (
          <p className="text-[12px] leading-snug text-ink-2">
            Ketuk <Share className="inline size-3.5 align-[-2px]" aria-label="Bagikan" /> lalu &ldquo;Tambah ke Layar Utama&rdquo;.
          </p>
        ) : (
          <p className="text-[12px] leading-snug text-ink-2">Buka Beruang seperti aplikasi, tanpa browser.</p>
        )}
      </div>
      {mode === "prompt" && (
        <button
          onClick={async () => {
            const e = window.__beruangInstall;
            if (!e) return;
            await e.prompt();
            const { outcome } = await e.userChoice;
            window.__beruangInstall = undefined;
            if (outcome === "accepted") setMode(null);
          }}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-lavender px-3 text-[13px] font-semibold text-night"
        >
          <Download className="size-4" aria-hidden /> Pasang
        </button>
      )}
      <button onClick={dismiss} aria-label="Jangan tampilkan lagi" className="-mr-1 grid size-8 shrink-0 place-items-center rounded-md text-ink-3">
        <X className="size-4" />
      </button>
    </div>
  );
}
