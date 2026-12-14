"use client";

import { Button } from "@/components/ui/button";
import { useChat } from "./context";

export function EmptyState({ loaded }: { loaded: boolean }) {
  const { openNewRoom, openPalette, appName } = useChat();
  // Rooms still loading (the last room opens next): the shape of a room, not a blank page.
  if (!loaded)
    return (
      <div className="flex flex-1 flex-col bg-cream" aria-busy="true" aria-label="Memuat ruangan">
        <div className="flex h-14 shrink-0 items-center gap-3 border-b border-lavender bg-header px-5">
          <span className="size-8 rounded-lg bg-lavender" />
          <span className="h-4 w-40 animate-pulse rounded bg-lavender" />
        </div>
        <div className="space-y-5 px-5 pt-8">
          {[260, 380, 200, 320].map((w, i) => (
            <div key={i} className="flex gap-3">
              <div className="size-8 shrink-0 animate-pulse rounded-full bg-wash" />
              <div className="h-12 animate-pulse rounded-2xl bg-paper" style={{ width: w }} />
            </div>
          ))}
        </div>
      </div>
    );
  return (
    <div className="grid flex-1 place-items-center bg-paper px-8">
      <div className="max-w-[440px]">
        <h1 className="text-[24px] font-semibold tracking-[-0.01em] text-ink">Mulai dengan satu ruangan</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-2">
          Di {appName}, setiap ruangan punya panel file sendiri. File yang dikirim bisa diteruskan ke ruangan lain
          tanpa upload ulang.
        </p>
        <div className="mt-6 flex gap-2">
          <Button onClick={openNewRoom}>Buat ruangan</Button>
          <Button variant="secondary" onClick={openPalette}>
            Cari ruangan
          </Button>
        </div>
      </div>
    </div>
  );
}
