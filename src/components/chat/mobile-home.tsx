"use client";

import { useState } from "react";
import Link from "next/link";
import { BellOff, ChevronRight, Hash, KeyRound, Lock, LogOut, MessageCircle, MessageCirclePlus, Moon, Plus, Search, ShieldCheck, User, Users } from "lucide-react";
import { signOut } from "@/lib/auth-client";
import { formatShortDate } from "@/lib/format";
import type { ConnectionState } from "@/lib/realtime/client";
import type { RoomSummary } from "@/lib/types";
import { Avatar } from "@/components/ui/avatar";
import { useChat } from "./context";
import { InstallHint } from "./install-hint";
import { StatusDialog } from "./status-dialog";
import { RoomRowsSkeleton } from "./app-skeleton";

type Tab = "ruangan" | "pesan" | "profil";

const connLabel: Record<ConnectionState, string> = {
  connecting: "Menghubungkan…",
  online: "Terhubung",
  offline: "Terputus, mencoba lagi…",
  polling: "Mode lokal",
};

/**
 * The phone's home screen (the desktop sidebar's job): a light page with a
 * lavender-to-dust wash at the top, white cards, a floating "new" button and
 * a bottom tab bar whose active tab opens into a labelled pill.
 */
export function MobileHome({ connection, hidden }: { connection: ConnectionState; hidden: boolean }) {
  const { rooms, me, openPalette, openNewRoom, openDirect, isAdmin } = useChat();
  const [tab, setTab] = useState<Tab>("ruangan");
  const [statusOpen, setStatusOpen] = useState(false);
  const groups = rooms.filter((r) => !r.isDirect);
  const dms = rooms.filter((r) => r.isDirect);
  const unread = (list: RoomSummary[]) => list.reduce((n, r) => n + (r.notify === "none" ? 0 : r.unread), 0);
  const firstName = me.name.replace(/^(dr|drg|ns)\.?\s+/i, "").split(" ")[0];

  return (
    <div className={`relative isolate flex min-h-0 w-full flex-col bg-cream md:hidden ${hidden ? "hidden" : ""}`}>
      <div aria-hidden className="atas-warna pointer-events-none absolute inset-x-0 top-0 -z-10 h-72" />

      <header className="z-10 flex shrink-0 items-center justify-between px-5 pb-2 pt-3">
        <span className="flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" width={36} height={36} className="size-9 rounded-xl shadow-sm" />
          <span className="leading-none">
            <span className="block font-[family-name:var(--font-display)] text-[22px] tracking-[0.02em] text-night">BERUANG</span>
            <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-2">Berkas antar ruang</span>
          </span>
        </span>
        <button onClick={() => setTab("profil")} aria-label="Profil" className="rounded-full ring-2 ring-white/80">
          <Avatar id={me.id} name={me.name} size={38} />
        </button>
      </header>

      <div key={tab} className="page-dissolve min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-32">
        {tab === "ruangan" && (
          <>
            <Greeting title={`Halo, ${firstName}`} connection={connection} />
            <SearchPill onClick={openPalette} />
            <InstallHint />
            <RoomCard title="Ruangan" rooms={groups} empty="Belum ada ruangan. Buat yang pertama dengan tombol di bawah." />
          </>
        )}
        {tab === "pesan" && (
          <>
            <h1 className="mt-2 text-[26px] font-extrabold tracking-[-0.01em] text-amethyst-strong">Pesan langsung</h1>
            <p className="mb-4 text-[14px] text-ink-2">Obrolan berdua, termasuk kirim dan terima file.</p>
            <RoomCard rooms={dms} empty="Belum ada pesan langsung. Mulai dengan tombol di bawah." />
          </>
        )}
        {tab === "profil" && <Profile connection={connection} onStatus={() => setStatusOpen(true)} />}
      </div>

      {tab !== "profil" && (
        <button
          onClick={tab === "ruangan" ? openNewRoom : openDirect}
          aria-label={tab === "ruangan" ? "Buat ruangan" : "Pesan baru"}
          className="fab absolute bottom-[calc(76px+max(env(safe-area-inset-bottom),8px))] right-4 z-20 inline-flex h-13 items-center gap-2 rounded-full bg-apricot pl-4 pr-5 text-[16px] font-bold text-night shadow-[0_10px_24px_-8px_rgba(251,168,131,0.9)] transition-transform active:scale-95"
        >
          {tab === "ruangan" ? <Plus className="size-5" strokeWidth={2.6} aria-hidden /> : <MessageCirclePlus className="size-5" aria-hidden />}
          {tab === "ruangan" ? "Ruangan" : "Pesan baru"}
        </button>
      )}

      <TabBar
        tab={tab}
        onTab={setTab}
        items={[
          { id: "ruangan", label: "Ruangan", icon: Users, count: unread(groups) },
          { id: "pesan", label: "Pesan", icon: MessageCircle, count: unread(dms) },
          { id: "profil", label: "Profil", icon: User, count: 0 },
        ]}
        admin={isAdmin}
      />
      <StatusDialog open={statusOpen} onClose={() => setStatusOpen(false)} />
    </div>
  );
}

function Greeting({ title, connection }: { title: string; connection: ConnectionState }) {
  return (
    <div className="mb-3 mt-2">
      <h1 className="text-[28px] font-extrabold leading-tight tracking-[-0.01em] text-amethyst-strong">{title}</h1>
      <p className="flex items-center gap-1.5 text-[14px] text-ink-2">
        <span
          className={`size-2 rounded-full ${connection === "online" ? "bg-sage" : connection === "offline" ? "bg-apricot" : "bg-ink-3"}`}
          aria-hidden
        />
        {connLabel[connection]}
      </p>
    </div>
  );
}

function SearchPill({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="card mb-3 flex h-12 w-full items-center gap-2.5 rounded-full px-4 text-left text-[15px] text-ink-3 active:scale-[0.99]"
    >
      <Search className="size-[18px] text-amethyst" aria-hidden />
      Cari ruangan, pesan, file
    </button>
  );
}

function RoomCard({ title, rooms, empty }: { title?: string; rooms: RoomSummary[]; empty: string }) {
  const { roomsLoaded } = useChat();
  if (!roomsLoaded) return <RoomRowsSkeleton />;
  return (
    <section className="card mt-3 overflow-hidden">
      {title && (
        <h2 className="px-4 pb-1 pt-3.5 text-[12px] font-bold uppercase tracking-[0.08em] text-ink-3">{title}</h2>
      )}
      {rooms.length === 0 ? (
        <p className="px-4 pb-5 pt-3 text-[14px] text-ink-2">{empty}</p>
      ) : (
        <ul className="divide-y divide-line/70">
          {rooms.map((r) => (
            <RoomRow key={r.id} room={r} />
          ))}
        </ul>
      )}
    </section>
  );
}

function RoomRow({ room }: { room: RoomSummary }) {
  const { selectRoom, presenceOf, statusOf } = useChat();
  const muted = room.notify === "none";
  const Icon = room.isPrivate ? Lock : Hash;
  const sub = room.isDirect ? (room.peer ? statusOf(room.peer) : null) : room.description;
  const hot = room.unread > 0 && !muted;
  return (
    <li>
      <button onClick={() => selectRoom(room.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors active:bg-wash">
        {room.isDirect && room.peer ? (
          <Avatar id={room.peer.id} name={room.peer.name} size={44} presence={presenceOf(room.peer.id)} />
        ) : (
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-lavender/60 text-amethyst-strong">
            <Icon className="size-5" aria-hidden />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-[16px] ${hot ? "font-bold text-ink" : "font-semibold text-ink"}`}>{room.name}</span>
          {sub && <span className="block truncate text-[13px] text-ink-2">{sub}</span>}
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <span className={`tabular text-[12px] ${hot ? "font-bold text-apricot-ink" : "text-ink-3"}`}>{formatShortDate(room.lastMessageAt)}</span>
          {room.unread > 0 ? (
            <span
              className={`tabular min-w-[22px] rounded-full px-1.5 text-center text-[11px] font-bold leading-[22px] ${
                muted ? "bg-line text-ink-2" : "bg-apricot text-night"
              }`}
              aria-label={`${room.unread} pesan belum dibaca`}
            >
              {room.unread > 99 ? "99+" : room.unread}
            </span>
          ) : muted ? (
            <BellOff className="size-3.5 text-ink-3" aria-label="Dibisukan" />
          ) : (
            <span className="h-[22px]" />
          )}
        </span>
      </button>
    </li>
  );
}

function Profile({ connection, onStatus }: { connection: ConnectionState; onStatus: () => void }) {
  const { me, myStatus, isAdmin, pushState } = useChat();
  const pushText =
    pushState === "on" ? "Push notification aktif" : pushState === "disabled-server" ? "Push belum diaktifkan admin server" : "Push notification mati";
  return (
    <>
      <h1 className="mt-2 text-[26px] font-extrabold tracking-[-0.01em] text-amethyst-strong">Profil</h1>
      <section className="card mt-3 flex items-center gap-4 p-4">
        <Avatar id={me.id} name={me.name} size={60} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[18px] font-bold text-ink">{me.name}</p>
          {me.username && <p className="truncate text-[14px] text-ink-2">@{me.username}</p>}
          <p className="mt-1 flex items-center gap-1.5 text-[13px] text-ink-2">
            <span className={`size-2 rounded-full ${connection === "online" ? "bg-sage" : "bg-ink-3"}`} aria-hidden />
            {connLabel[connection]}
          </p>
        </div>
      </section>

      <section className="card mt-3 overflow-hidden">
        <button onClick={onStatus} className="flex w-full items-center gap-3 px-4 py-3.5 text-left active:bg-wash">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-lavender/60 text-amethyst-strong">
            {myStatus.dnd ? <Moon className="size-5" aria-hidden /> : <MessageCircle className="size-5" aria-hidden />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-semibold text-ink">{myStatus.statusText || "Atur status"}</span>
            <span className="block truncate text-[13px] text-ink-2">
              {myStatus.dnd ? "Jangan ganggu aktif" : "Status, jangan ganggu"} · {pushText}
            </span>
          </span>
          <ChevronRight className="size-5 text-ink-3" aria-hidden />
        </button>
      </section>

      <section className="card mt-3 overflow-hidden">
        <ul className="divide-y divide-line/70">
          {isAdmin && (
            <MenuRow href="/admin" icon={ShieldCheck} label="Halaman admin" hint="Pengguna, ruangan, log" />
          )}
          <MenuRow href="/ganti-password" icon={KeyRound} label="Ganti kata sandi" />
          <li>
            <button
              onClick={async () => {
                await signOut();
                window.location.href = "/masuk";
              }}
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-danger active:bg-wash"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-dust/50">
                <LogOut className="size-5" aria-hidden />
              </span>
              <span className="flex-1 text-[16px] font-semibold">Keluar</span>
            </button>
          </li>
        </ul>
      </section>
    </>
  );
}

function MenuRow({ href, icon: Icon, label, hint }: { href: string; icon: typeof User; label: string; hint?: string }) {
  return (
    <li>
      <Link href={href} className="flex items-center gap-3 px-4 py-3.5 active:bg-wash">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-sage-wash text-sage-ink">
          <Icon className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-semibold text-ink">{label}</span>
          {hint && <span className="block text-[13px] text-ink-2">{hint}</span>}
        </span>
        <ChevronRight className="size-5 text-ink-3" aria-hidden />
      </Link>
    </li>
  );
}

function TabBar({
  tab,
  onTab,
  items,
  admin,
}: {
  tab: Tab;
  onTab: (t: Tab) => void;
  items: { id: Tab; label: string; icon: typeof User; count: number }[];
  admin: boolean;
}) {
  return (
    <nav
      aria-label="Navigasi utama"
      className="absolute inset-x-0 bottom-0 z-30 border-t border-line/70 bg-paper/95 pb-[max(env(safe-area-inset-bottom),8px)] backdrop-blur"
    >
      <ul className="mx-auto flex max-w-md items-center justify-around px-3 pt-2">
        {items.map((it) => {
          const active = it.id === tab;
          return (
            <li key={it.id}>
              <button
                onClick={() => onTab(it.id)}
                aria-current={active ? "page" : undefined}
                aria-label={it.label}
                className={`tab-pill group flex h-11 items-center rounded-full px-3.5 ${active ? "bg-lavender text-night" : "text-ink-3"}`}
              >
                <TabIcon icon={it.icon} count={it.count} />
                <span className="tab-label grid" data-open={active || undefined}>
                  <span className="min-w-0 overflow-hidden whitespace-nowrap">
                    <span className="block pl-3 text-[14px] font-bold">{it.label}</span>
                  </span>
                </span>
              </button>
            </li>
          );
        })}
        {admin && (
          <li>
            <Link href="/admin" aria-label="Admin" className="group flex h-11 items-center rounded-full px-3.5 text-ink-3">
              <TabIcon icon={ShieldCheck} count={0} />
            </Link>
          </li>
        )}
      </ul>
    </nav>
  );
}

function TabIcon({ icon: Icon, count }: { icon: typeof User; count: number }) {
  return (
    <span className="relative grid place-items-center transition-transform duration-150 group-active:scale-90">
      <Icon className="size-[22px]" aria-hidden />
      {count > 0 && (
        <span className="tabular absolute -right-2.5 -top-1.5 min-w-[18px] rounded-full bg-apricot px-1 text-center text-[10px] font-bold leading-[18px] text-night ring-2 ring-paper">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </span>
  );
}
