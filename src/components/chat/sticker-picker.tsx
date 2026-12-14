"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { STICKER_PACKS, getSticker, type Sticker } from "@/config/stickers";

const RECENT_KEY = "beruang:recent-stickers";

function readRecent(): Sticker[] {
  try {
    const ids: string[] = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    // Old ids resolve to their replacement, so the same sticker can come back twice.
    const seen = new Set<string>();
    return ids.map(getSticker).filter((s): s is Sticker => !!s && !seen.has(s.id) && !!seen.add(s.id));
  } catch {
    return [];
  }
}

function pushRecent(id: string) {
  const ids = [id, ...readRecent().map((s) => s.id).filter((x) => x !== id)].slice(0, 8);
  localStorage.setItem(RECENT_KEY, JSON.stringify(ids));
}

/** Popover above the composer. Click (or Enter) sends at once, like any chat app. */
export function StickerPicker({
  open,
  onClose,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (id: string) => void;
}) {
  const [recent] = useState(readRecent);
  const tabs = [...(recent.length ? [{ id: "recent", name: "Terakhir", stickers: recent }] : []), ...STICKER_PACKS];
  const [tab, setTab] = useState(tabs[0]?.id ?? "");
  const panel = useRef<HTMLDivElement>(null);
  const current = tabs.find((t) => t.id === tab) ?? tabs[0];

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const onDown = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node) && !(e.target as HTMLElement).closest("[data-sticker-toggle]")) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={panel}
          role="dialog"
          aria-label="Pilih stiker"
          initial={{ opacity: 0, y: 8, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 4, transition: { duration: 0.12 } }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          style={{ transformOrigin: "bottom left" }}
          className="absolute bottom-[calc(100%+8px)] left-0 z-20 w-[380px] max-w-[calc(100vw-16px)] overflow-hidden rounded-xl border border-line bg-paper shadow-[0_2px_4px_rgba(45,36,54,0.06),0_20px_40px_-16px_rgba(45,36,54,0.3)]"
        >
          {tabs.length === 0 ? (
            <p className="p-4 text-[13px] text-ink-2">Belum ada stiker. Tambahkan gambar ke folder public/stickers.</p>
          ) : (
            <>
              <div className="flex gap-1 border-b border-line px-2 pt-2" role="tablist">
                {tabs.map((t) => (
                  <button
                    key={t.id}
                    role="tab"
                    aria-selected={t.id === current?.id}
                    onClick={() => setTab(t.id)}
                    className="relative px-2.5 pb-2 pt-1 text-[13px] font-medium text-ink-2 transition-colors hover:text-ink aria-selected:text-ink"
                  >
                    {t.name}
                    {t.id === current?.id && (
                      <motion.span layoutId="sticker-tab" className="absolute inset-x-1 bottom-0 h-0.5 rounded-full bg-amethyst" />
                    )}
                  </button>
                ))}
              </div>
              <div className="grid max-h-[280px] grid-cols-4 gap-1 overflow-y-auto p-2">
                {current?.stickers.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => {
                      pushRecent(s.id);
                      onPick(s.id);
                    }}
                    title={s.label}
                    aria-label={`Kirim stiker ${s.label}`}
                    className="group grid aspect-square place-items-center rounded-lg p-1.5 transition-colors hover:bg-wash"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={s.src}
                      alt=""
                      loading="lazy"
                      className="size-full object-contain transition-transform duration-150 ease-out-expo group-hover:scale-[1.08] group-active:scale-95"
                    />
                  </button>
                ))}
              </div>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
