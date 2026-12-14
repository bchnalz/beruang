"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import Link from "next/link";
import { BellOff, Hash, KeyRound, Lock, LogOut, Moon, Plus, Search, MessageCirclePlus, ShieldCheck } from "lucide-react";
import { StatusDialog } from "./status-dialog";
import { signOut } from "@/lib/auth-client";
import type { ConnectionState } from "@/lib/realtime/client";
import type { RoomSummary } from "@/lib/types";
import { Avatar } from "@/components/ui/avatar";
import { useToast } from "@/components/ui/toasts";
import { useChat } from "./context";

const connLabel: Record<ConnectionState, string> = {
  connecting: "Menghubungkan…",
  online: "Terhubung",
  offline: "Terputus, mencoba lagi…",
  polling: "Mode lokal",
};

/** Desktop only: on a phone MobileHome takes this place. */
export function Sidebar({ connection }: { connection: ConnectionState }) {
  const { appName, rooms, roomsLoaded, me, isAdmin, openNewRoom, openPalette, openDirect, myStatus, presenceOf } = useChat();
  const [statusOpen, setStatusOpen] = useState(false);
  const groups = rooms.filter((r) => !r.isDirect);
  const dms = rooms.filter((r) => r.isDirect);
  const isMac = typeof navigator !== "undefined" && /Mac/.test(navigator.platform);

  return (
    <aside className="surface-plum flex w-[264px] shrink-0 flex-col max-md:hidden">
      <div className="flex h-14 items-center justify-between px-4">
        <span className="flex items-center gap-2 text-[17px] font-semibold tracking-[-0.01em] text-ink">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.png" alt="" width={26} height={26} className="rounded-md" />
          {appName}
        </span>
        {isAdmin && (
          <Link
            href="/admin"
            title="Halaman admin: pengguna, ruangan, log"
            className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] font-medium text-ink-2 transition-colors hover:bg-paper hover:text-ink"
          >
            <ShieldCheck className="size-3.5" aria-hidden /> Admin
          </Link>
        )}
      </div>

      <div className="px-3 pb-2">
        <button
          onClick={openPalette}
          className="flex h-8 w-full items-center gap-2 rounded-lg bg-paper px-2.5 text-[13px] text-ink-2 transition-colors hover:bg-line-strong hover:text-ink"
        >
          <Search className="size-3.5" aria-hidden />
          <span className="flex-1 text-left">Cari ruangan, pesan, file</span>
          <kbd className="rounded border border-line-strong px-1 font-sans text-[11px] text-ink-3">{isMac ? "⌘K" : "Ctrl K"}</kbd>
        </button>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-2 pb-4 pt-2">
        <Section title="Ruangan" onAdd={openNewRoom} addLabel="Buat ruangan">
          {groups.map((r) => (
            <RoomItem key={r.id} room={r} />
          ))}
          {!roomsLoaded &&
            [70, 55, 80, 60].map((w, i) => (
              <li key={i} aria-hidden className="mx-2 my-2 h-4 animate-pulse rounded-md bg-paper/60" style={{ width: `${w}%` }} />
            ))}
          {roomsLoaded && groups.length === 0 && <p className="px-2 py-1 text-[13px] text-ink-3">Belum ada ruangan.</p>}
        </Section>
        <Section title="Pesan langsung" onAdd={openDirect} addLabel="Pesan baru" addIcon={<MessageCirclePlus className="size-3.5" />}>
          {dms.map((r) => (
            <RoomItem key={r.id} room={r} />
          ))}
        </Section>
      </nav>

      <div className="flex items-center gap-1.5 border-t border-line bg-[#3a2e45] px-2 py-2">
        <button
          onClick={() => setStatusOpen(true)}
          title="Atur status, jangan ganggu, dan notifikasi"
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-paper"
        >
          <Avatar id={me.id} name={me.name} size={30} presence={presenceOf(me.id) ?? undefined} />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1 truncate text-[13px] font-medium text-ink">
              <span className="truncate">{me.name}</span>
              {myStatus.dnd && <Moon className="size-3 shrink-0 text-ink-3" aria-label="Jangan ganggu" />}
            </span>
            <span className="flex items-center gap-1.5 text-[12px] text-ink-2">
              <span
                title={connLabel[connection]}
                className={`size-1.5 shrink-0 rounded-full ${
                  connection === "online" ? "bg-sage" : connection === "offline" ? "bg-apricot" : "bg-ink-3"
                }`}
              />
              <span className="truncate">{myStatus.statusText || (connection === "online" ? "Atur status" : connLabel[connection])}</span>
            </span>
          </span>
        </button>
        <Link
          href="/ganti-password"
          aria-label="Ganti kata sandi"
          title="Ganti kata sandi"
          className="grid size-7 place-items-center rounded-md text-ink-3 transition-colors hover:bg-paper hover:text-ink"
        >
          <KeyRound className="size-4" />
        </Link>
        <button
          aria-label="Keluar"
          title="Keluar"
          onClick={async () => {
            await signOut();
            window.location.href = "/masuk";
          }}
          className="grid size-7 place-items-center rounded-md text-ink-3 transition-colors hover:bg-paper hover:text-ink"
        >
          <LogOut className="size-4" />
        </button>
      </div>
      <StatusDialog open={statusOpen} onClose={() => setStatusOpen(false)} />
    </aside>
  );
}

function Section(props: {
  title: string;
  onAdd: () => void;
  addLabel: string;
  addIcon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between px-2">
        <h3 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-lavender">{props.title}</h3>
        <button
          onClick={props.onAdd}
          aria-label={props.addLabel}
          title={props.addLabel}
          className="grid size-6 place-items-center rounded-md text-ink-3 transition-colors hover:bg-paper hover:text-ink"
        >
          {props.addIcon ?? <Plus className="size-3.5" />}
        </button>
      </div>
      <ul className="space-y-px">{props.children}</ul>
    </div>
  );
}

function RoomItem({ room }: { room: RoomSummary }) {
  const { activeRoomId, selectRoom, sendFiles, pulseRoomId, presenceOf } = useChat();
  const muted = room.notify === "none";
  const toast = useToast();
  const [dragOver, setDragOver] = useState(false);
  const active = room.id === activeRoomId;
  const Icon = room.isPrivate ? Lock : Hash;

  return (
    <li
      data-room-id={room.id}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const files = [...e.dataTransfer.files];
        if (!files.length) return;
        sendFiles(room.id, files);
        toast("ok", `Mengirim ${files.length} file ke ${room.name}`);
      }}
    >
      <motion.button
        onClick={() => selectRoom(room.id)}
        animate={pulseRoomId === room.id ? { scale: [1, 1.03, 1] } : { scale: 1 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        aria-current={active ? "page" : undefined}
        className={`group relative flex h-8 w-full items-center gap-2 rounded-lg px-2 text-left text-[14px] transition-colors duration-150 ${
          dragOver
            ? "bg-dust text-night ring-2 ring-apricot"
            : active
              ? "bg-lavender font-semibold text-night shadow-[0_1px_3px_rgba(20,12,28,0.35)]"
              : room.unread
                ? "font-semibold text-ink hover:bg-paper"
                : "text-ink-2 hover:bg-paper hover:text-ink"
        }`}
      >
        {room.isDirect && room.peer ? (
          <Avatar id={room.peer.id} name={room.peer.name} size={20} presence={presenceOf(room.peer.id)} />
        ) : (
          <Icon className={`size-4 shrink-0 ${active ? "text-amethyst-strong" : "text-ink-3"}`} aria-hidden />
        )}
        <span className="flex-1 truncate">{room.name}</span>
        {muted && <BellOff className={`size-3 shrink-0 ${active ? "text-night/60" : "text-ink-3"}`} aria-label="Dibisukan" />}
        <AnimatePresence>
          {room.unread > 0 && !active && (
            <motion.span
              key="badge"
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.6, opacity: 0, transition: { duration: 0.1 } }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className={`tabular min-w-5 rounded-full px-1.5 text-center text-[11px] font-semibold leading-5 ${
                muted ? "bg-line-strong text-ink-2" : "bg-apricot text-apricot-ink"
              }`}
              aria-label={`${room.unread} pesan belum dibaca`}
            >
              {room.unread > 99 ? "99+" : room.unread}
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>
    </li>
  );
}
