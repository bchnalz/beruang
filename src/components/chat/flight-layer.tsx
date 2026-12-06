"use client";

import { AnimatePresence, motion } from "motion/react";
import { FileText } from "lucide-react";
import type { Flight } from "./context";

/**
 * The one authored moment: a forwarded file visibly travels from where it was
 * to each destination room in the sidebar, then the room pulses once.
 */
export function FlightLayer({ flights, onLanded }: { flights: Flight[]; onLanded: (f: Flight) => void }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-[70]" aria-hidden>
      <AnimatePresence>
        {flights.map((f, i) => {
          const target = document.querySelector(`[data-room-id="${f.toRoomId}"]`)?.getBoundingClientRect();
          if (!target) {
            queueMicrotask(() => onLanded(f));
            return null;
          }
          const startX = f.from.left + Math.min(f.from.width, 220) / 2 - 90;
          const startY = f.from.top + f.from.height / 2 - 16;
          return (
            <motion.div
              key={f.id}
              initial={{ x: startX, y: startY, scale: 1, opacity: 0 }}
              animate={{
                x: [startX, (startX + target.left) / 2, target.left + 8],
                y: [startY, Math.min(startY, target.top) - 40, target.top],
                scale: [1, 0.9, 0.45],
                opacity: [1, 1, 0],
              }}
              transition={{ duration: 0.62, delay: i * 0.07, ease: [0.16, 1, 0.3, 1], times: [0, 0.45, 1] }}
              onAnimationComplete={() => onLanded(f)}
              className="absolute left-0 top-0 flex h-8 w-[180px] items-center gap-2 rounded-lg border border-amethyst/40 bg-paper px-2.5 text-[12px] font-medium text-ink shadow-[0_8px_20px_-8px_rgba(45,36,54,0.35)]"
            >
              <FileText className="size-3.5 shrink-0 text-amethyst" />
              <span className="truncate">{f.name}</span>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
