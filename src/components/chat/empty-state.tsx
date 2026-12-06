"use client";

import { Button } from "@/components/ui/button";
import { useChat } from "./context";

export function EmptyState({ loaded }: { loaded: boolean }) {
  const { openNewRoom, openPalette, appName } = useChat();
  if (!loaded) return <div className="flex-1 bg-paper" />;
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
