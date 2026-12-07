"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useDragControls } from "motion/react";
import { X } from "lucide-react";

/**
 * Bottom sheet for phones: slides up from the bottom edge, closes with the
 * backdrop, Escape, the close button or a downward drag on the handle.
 * Rendered in a portal so a transformed ancestor (animated messages) cannot
 * trap its fixed position.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  tone = "paper",
  tall = false,
  headerExtra,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  tone?: "paper" | "sage";
  /** Fixed height (file list) instead of fitting the content (menus). */
  tall?: boolean;
  headerExtra?: React.ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const drag = useDragControls();
  // The finger that long-pressed to open the sheet lifts over the backdrop; that lift is not a "close".
  const openedAt = useRef(0);

  useEffect(() => {
    if (!open) return;
    openedAt.current = performance.now();
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    requestAnimationFrame(() => panel.current?.focus({ preventScroll: true }));
    return () => {
      window.removeEventListener("keydown", onKey);
      prev?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end">
          <motion.div
            className="absolute inset-0 bg-night/35"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.15 } }}
            transition={{ duration: 0.2 }}
            onClick={() => performance.now() - openedAt.current > 450 && onClose()}
          />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={title ?? "Menu"}
            tabIndex={-1}
            drag="y"
            dragListener={false}
            dragControls={drag}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 90 || info.velocity.y > 500) onClose();
            }}
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%", transition: { duration: 0.18, ease: [0.4, 0, 1, 1] } }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className={`relative flex max-h-[88%] flex-col rounded-t-2xl outline-none shadow-[0_-12px_32px_-12px_rgba(45,36,54,0.35)] ${
              tone === "sage" ? "bg-sage-wash" : "bg-paper"
            } ${tall ? "h-[78%]" : ""}`}
          >
            <div
              onPointerDown={(e) => drag.start(e)}
              className={`shrink-0 touch-none rounded-t-2xl ${tone === "sage" ? "bg-sage" : ""}`}
            >
              <div className="flex justify-center pt-2 pb-1" aria-hidden>
                <span className={`h-1 w-10 rounded-full ${tone === "sage" ? "bg-night/25" : "bg-line-strong"}`} />
              </div>
              {title && (
                <div className="flex items-center gap-2 px-4 pb-2.5">
                  <h2 className="flex-1 truncate text-[16px] font-semibold text-night">{title}</h2>
                  {headerExtra}
                  <button
                    onClick={onClose}
                    aria-label="Tutup"
                    className="grid size-9 place-items-center rounded-full text-ink-2 transition-colors active:bg-black/10"
                  >
                    <X className="size-5" />
                  </button>
                </div>
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[max(12px,env(safe-area-inset-bottom))]">
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
