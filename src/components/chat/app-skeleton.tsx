/**
 * Static shell shown while the session is read and the first rooms load;
 * mirrors the real layout so the screen never flashes empty. Desktop: the
 * plum sidebar and the chat area. Phone: the home screen with its cards and
 * tab bar.
 */
export function AppSkeleton({ appName }: { appName: string }) {
  return (
    <div className="app-frame flex bg-cream md:min-w-[840px]" aria-busy="true" aria-label={`Memuat ${appName}`}>
      <aside className="surface-plum flex w-[264px] shrink-0 flex-col max-md:hidden">
        <div className="flex h-14 items-center gap-2 px-4 text-[17px] font-semibold tracking-[-0.01em] text-ink">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.png" alt="" width={26} height={26} className="rounded-md" />
          {appName}
        </div>
        <div className="space-y-2 px-3 pt-1">
          <div className="h-8 rounded-lg bg-paper/70" />
          {[70, 55, 80, 60, 45].map((w, i) => (
            <div key={i} className="h-6 animate-pulse rounded-md bg-paper/60" style={{ width: `${w}%` }} />
          ))}
        </div>
      </aside>
      <div className="flex-1 max-md:hidden">
        <div className="h-14 border-b border-lavender bg-header" />
      </div>
      <MobileSkeleton />
    </div>
  );
}

/** The phone home screen before its rooms arrive. */
export function MobileSkeleton() {
  return (
    <div className="relative isolate flex min-h-0 w-full flex-col bg-cream md:hidden" aria-hidden>
      <div className="atas-warna pointer-events-none absolute inset-x-0 top-0 -z-10 h-72" />
      <div className="flex items-center justify-between px-5 pb-2 pt-3">
        <span className="flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" width={36} height={36} className="size-9 rounded-xl shadow-sm" />
          <span className="font-[family-name:var(--font-display)] text-[22px] tracking-[0.02em] text-night">BERUANG</span>
        </span>
        <span className="size-[38px] rounded-full bg-white/70" />
      </div>
      <div className="px-4">
        <div className="mt-3 h-8 w-44 animate-pulse rounded-lg bg-white/60" />
        <div className="mt-2 h-4 w-24 animate-pulse rounded bg-white/50" />
        <div className="card mt-4 h-12 rounded-full" />
        <RoomRowsSkeleton />
      </div>
      <div className="absolute inset-x-0 bottom-0 h-[calc(60px+max(env(safe-area-inset-bottom),8px))] border-t border-line/70 bg-paper/95" />
    </div>
  );
}

export function RoomRowsSkeleton() {
  return (
    <div className="card mt-3 overflow-hidden px-4 py-2">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-3 py-3">
          <span className="size-11 shrink-0 animate-pulse rounded-2xl bg-lavender/40" />
          <span className="flex-1 space-y-2">
            <span className="block h-3.5 w-2/5 animate-pulse rounded bg-wash" />
            <span className="block h-3 w-3/5 animate-pulse rounded bg-wash" />
          </span>
        </div>
      ))}
    </div>
  );
}
