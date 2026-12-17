"use client";

import { Check, CheckCheck, Clock } from "lucide-react";
import type { MessageDTO, ReadMarker } from "@/lib/types";

export interface ReadState {
  /** sent: nobody has read it yet. some: part of a group has. all: everyone it waits for has. */
  level: "sent" | "some" | "all";
  readers: ReadMarker[];
  unread: ReadMarker[];
}

/**
 * Who has read one of my messages. Members who joined after it was sent are
 * not waited for. Markers not loaded yet read as "sent".
 */
export function readState(m: Pick<MessageDTO, "createdAt">, markers: ReadMarker[] | undefined): ReadState {
  const waitFor = (markers ?? []).filter((r) => r.joinedAt <= m.createdAt);
  const readers = waitFor.filter((r) => r.lastReadAt >= m.createdAt);
  const unread = waitFor.filter((r) => r.lastReadAt < m.createdAt);
  const level = readers.length === 0 ? "sent" : unread.length === 0 ? "all" : "some";
  return { level, readers, unread };
}

export function readLabel({ level, readers, unread }: ReadState) {
  if (level === "sent") return "Terkirim, belum dibaca";
  if (level === "all") return readers.length > 1 ? "Dibaca semua" : "Dibaca";
  return `Dibaca ${readers.length} dari ${readers.length + unread.length}`;
}

/** WhatsApp-style ticks after the time of my own messages. */
export function ReadTicks({ state, pending }: { state: ReadState; pending?: boolean }) {
  if (pending) {
    return (
      <span role="img" aria-label="Mengirim" title="Mengirim" className="inline-grid">
        <Clock className="size-3" aria-hidden />
      </span>
    );
  }
  const label = readLabel(state);
  const names = state.readers.map((r) => r.name).join(", ");
  const Icon = state.level === "sent" ? Check : CheckCheck;
  return (
    <span
      role="img"
      aria-label={label}
      title={names ? `${label}: ${names}` : label}
      data-read={state.level}
      className={`inline-grid ${state.level === "all" ? "text-tick-read" : ""}`}
    >
      <Icon className="size-[15px]" strokeWidth={2.25} aria-hidden />
    </span>
  );
}

/** The small line under my latest message, as in Messenger. */
export function statusLine({ level, readers, unread }: ReadState, direct: boolean) {
  if (level === "sent") return "Terkirim";
  if (direct) return "Dibaca";
  if (level === "all") return readers.length > 1 ? "Dibaca semua" : `Dibaca oleh ${readers[0].name}`;
  const names = readers.length <= 2 ? readers.map((r) => r.name).join(", ") : `${readers.length} orang`;
  return `Dibaca oleh ${names} · ${unread.length} belum`;
}
