"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Hash, Lock, LogIn, Search } from "lucide-react";
import { api } from "@/lib/api";
import { formatShortDate } from "@/lib/format";
import type { SearchHit } from "@/lib/types";
import { Avatar } from "@/components/ui/avatar";
import { useToast } from "@/components/ui/toasts";
import { useChat } from "./context";
import { FileGlyph } from "./file-card";

type Joinable = { id: string; name: string; description: string | null };
type Item =
  | { kind: "room"; id: string; label: string; sub?: string; isPrivate: boolean; peer?: { id: string; name: string } | null }
  | { kind: "join"; id: string; label: string; sub?: string }
  | { kind: "hit"; id: string; hit: SearchHit };

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <AnimatePresence>{open && <Palette key="palette" onClose={onClose} />}</AnimatePresence>;
}

function Palette({ onClose }: { onClose: () => void }) {
  const { rooms, selectRoom, reloadRooms } = useChat();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<{ term: string; list: SearchHit[] }>({ term: "", list: [] });
  const [joinable, setJoinable] = useState<Joinable[]>([]);
  const [cursor, setCursor] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const term = q.trim();
  const searching = term.length >= 2 && hits.term !== term;

  useEffect(() => {
    requestAnimationFrame(() => input.current?.focus());
    api<{ rooms: Joinable[] }>("/api/rooms/joinable")
      .then((r) => setJoinable(r.rooms))
      .catch(() => {});
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Debounced full-text search over messages and file names.
  useEffect(() => {
    if (term.length < 2) return;
    const t = setTimeout(() => {
      api<{ hits: SearchHit[] }>(`/api/search?q=${encodeURIComponent(term)}`)
        .then((r) => setHits({ term, list: r.hits }))
        .catch(() => setHits({ term, list: [] }));
    }, 220);
    return () => clearTimeout(t);
  }, [term]);

  const items: Item[] = useMemo(() => {
    const t = term.toLowerCase();
    const roomItems: Item[] = rooms
      .filter((r) => r.name.toLowerCase().includes(t))
      .slice(0, 8)
      .map((r) => ({ kind: "room", id: r.id, label: r.name, sub: r.description ?? undefined, isPrivate: r.isPrivate, peer: r.peer }));
    const joinItems: Item[] = joinable
      .filter((r) => r.name.toLowerCase().includes(t))
      .slice(0, 5)
      .map((r) => ({ kind: "join", id: r.id, label: r.name, sub: r.description ?? undefined }));
    const hitItems: Item[] =
      term.length >= 2 && hits.term === term ? hits.list.map((h) => ({ kind: "hit", id: h.message.id, hit: h })) : [];
    return [...roomItems, ...joinItems, ...hitItems];
  }, [rooms, joinable, hits, term]);

  async function choose(item: Item) {
    if (item.kind === "room") selectRoom(item.id);
    else if (item.kind === "hit") selectRoom(item.hit.message.roomId);
    else {
      try {
        await api(`/api/rooms/${item.id}/join`, { method: "POST" });
        await reloadRooms();
        selectRoom(item.id);
        toast("ok", `Bergabung ke ${item.label}`);
      } catch (err) {
        toast("error", err instanceof Error ? err.message : "Gagal bergabung.");
        return;
      }
    }
    onClose();
  }

  const sectionOf = (i: Item) => (i.kind === "room" ? "Ruangan Anda" : i.kind === "join" ? "Ruangan publik lain" : "Pesan dan file");

  return (
        <div className="fixed inset-0 z-50 flex justify-center pt-[14vh] max-md:pt-0">
          <motion.div
            className="fixed inset-0 bg-ink/25"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-label="Cari"
            initial={{ opacity: 0, y: -6, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.99, transition: { duration: 0.1 } }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative h-fit w-[620px] max-w-[calc(100vw-32px)] overflow-hidden rounded-xl border border-line bg-paper max-md:flex max-md:h-full max-md:max-w-full max-md:flex-col max-md:rounded-none max-md:border-0 max-md:pt-[env(safe-area-inset-top)] shadow-[0_2px_4px_rgba(45,36,54,0.06),0_24px_48px_-16px_rgba(45,36,54,0.3)]"
          >
            <div className="flex items-center gap-2.5 border-b border-line px-4 max-md:bg-header max-md:pr-1.5">
              <Search className="size-4 text-ink-3" aria-hidden />
              <input
                ref={input}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setCursor(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setCursor((c) => Math.min(c + 1, items.length - 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setCursor((c) => Math.max(c - 1, 0));
                  } else if (e.key === "Enter" && items[cursor]) {
                    e.preventDefault();
                    void choose(items[cursor]);
                  }
                }}
                placeholder="Cari ruangan, pesan, atau nama file"
                aria-label="Cari"
                className="h-12 flex-1 bg-transparent text-[15px] text-ink placeholder:text-ink-3 focus:outline-none"
              />
              {searching && <span className="size-3.5 animate-spin rounded-full border-2 border-lavender border-t-amethyst" />}
              <button onClick={onClose} className="h-10 rounded-lg px-3 text-[15px] font-medium text-amethyst-strong md:hidden">
                Batal
              </button>
            </div>
            <ul className="max-h-[420px] overflow-y-auto overscroll-contain p-2 max-md:max-h-none max-md:flex-1 max-md:pb-[env(safe-area-inset-bottom)]" role="listbox">
              {items.map((item, i) => {
                const header = i === 0 || sectionOf(items[i - 1]) !== sectionOf(item);
                const active = i === cursor;
                return (
                  <li key={`${item.kind}-${item.id}`}>
                    {header && <p className="px-2 pb-1 pt-2 text-[12px] font-semibold text-ink-2">{sectionOf(item)}</p>}
                    <button
                      role="option"
                      aria-selected={active}
                      onMouseMove={() => setCursor(i)}
                      onClick={() => void choose(item)}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors max-md:py-2.5 ${active ? "bg-wash" : ""}`}
                    >
                      <ItemRow item={item} />
                    </button>
                  </li>
                );
              })}
              {items.length === 0 && (
                <li className="px-3 py-6 text-center text-[14px] text-ink-2">
                  {term.length < 2 ? "Ketik minimal 2 huruf untuk mencari pesan dan file." : "Tidak ada hasil."}
                </li>
              )}
            </ul>
          </motion.div>
        </div>
  );
}

function ItemRow({ item }: { item: Item }) {
  if (item.kind === "hit") {
    const m = item.hit.message;
    return (
      <>
        {m.file ? <FileGlyph file={m.file} size={28} /> : <Avatar id={m.sender.id} name={m.sender.name} size={28} />}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] text-ink">{m.file ? m.file.name : m.body}</span>
          <span className="block truncate text-[12px] text-ink-2">
            {m.sender.name} di {item.hit.roomName} · {formatShortDate(m.createdAt)}
          </span>
        </span>
      </>
    );
  }
  const Icon = item.kind === "join" ? LogIn : item.kind === "room" && item.isPrivate ? Lock : Hash;
  return (
    <>
      {item.kind === "room" && item.peer ? (
        <Avatar id={item.peer.id} name={item.peer.name} size={28} />
      ) : (
        <span className="grid size-7 place-items-center rounded-lg bg-wash">
          <Icon className="size-3.5 text-ink-2" aria-hidden />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-medium text-ink">{item.label}</span>
        {item.sub && <span className="block truncate text-[12px] text-ink-2">{item.sub}</span>}
      </span>
      {item.kind === "join" && <span className="text-[12px] font-medium text-amethyst-strong">Gabung</span>}
    </>
  );
}
