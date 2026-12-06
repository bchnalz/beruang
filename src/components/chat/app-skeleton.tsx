/** Static shell shown while the session is read; mirrors the real layout. */
export function AppSkeleton({ appName }: { appName: string }) {
  return (
    <div className="flex h-dvh min-w-[960px] bg-cream" aria-busy="true" aria-label="Memuat">
      <aside className="w-[264px] shrink-0 border-r border-line bg-wash">
        <div className="flex h-14 items-center px-4 text-[17px] font-semibold tracking-[-0.01em] text-ink">{appName}</div>
        <div className="space-y-2 px-3 pt-2">
          <div className="h-8 rounded-lg bg-paper/70" />
          {[70, 55, 80, 60].map((w, i) => (
            <div key={i} className="h-6 animate-pulse rounded-md bg-paper/60" style={{ width: `${w}%` }} />
          ))}
        </div>
      </aside>
      <div className="flex-1 bg-paper" />
    </div>
  );
}
