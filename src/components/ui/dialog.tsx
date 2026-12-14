"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";

/**
 * Lightweight modal: used only where focus must be protected (create room,
 * forward to several rooms). Escape and backdrop click close it.
 */
export function Dialog({
  open,
  onClose,
  title,
  children,
  width = 480,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  width?: number;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      // Keep Tab inside the dialog so keyboard users don't land behind it.
      if (e.key !== "Tab" || !panel.current) return;
      const items = [
        ...panel.current.querySelectorAll<HTMLElement>(
          'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])',
        ),
      ].filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (e.shiftKey && (active === first || !panel.current.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !panel.current.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    requestAnimationFrame(() =>
      panel.current?.querySelector<HTMLElement>("input,textarea,button:not([data-close])")?.focus(),
    );
    return () => {
      window.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 grid place-items-start justify-center overflow-y-auto pt-[12vh] max-md:flex max-md:flex-col max-md:justify-end max-md:overflow-hidden max-md:pt-0">
          <motion.div
            className="fixed inset-0 bg-ink/25"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
          />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            style={{ width }}
            className="relative max-w-[calc(100vw-32px)] rounded-xl border border-line bg-paper max-md:flex max-md:max-h-[92%] max-md:w-full! max-md:max-w-full max-md:flex-col max-md:overflow-y-auto max-md:rounded-b-none max-md:rounded-t-2xl max-md:border-x-0 max-md:border-b-0 max-md:pb-[env(safe-area-inset-bottom)] shadow-[0_2px_4px_rgba(45,36,54,0.06),0_24px_48px_-16px_rgba(45,36,54,0.28)]"
            initial={{ opacity: 0, y: 8, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.99, transition: { duration: 0.12 } }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="flex items-center justify-between rounded-t-xl border-b border-lavender bg-header px-5 py-3.5 max-md:sticky max-md:top-0 max-md:z-[1] max-md:rounded-t-2xl max-md:px-4">
              <h2 className="text-[16px] font-semibold text-night">{title}</h2>
              <button
                data-close
                onClick={onClose}
                aria-label="Tutup"
                className="grid size-7 place-items-center max-md:size-10 rounded-md text-night/60 transition-colors hover:bg-wash hover:text-night"
              >
                <X className="size-4" />
              </button>
            </div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
