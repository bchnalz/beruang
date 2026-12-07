"use client";

import { memo } from "react";
import { motion } from "motion/react";
import { CornerUpRight } from "lucide-react";
import { formatTime } from "@/lib/format";
import type { MessageDTO } from "@/lib/types";
import { Avatar } from "@/components/ui/avatar";
import { FileCard } from "./file-card";
import { getSticker } from "@/config/stickers";

/** Highlight @mentions and turn URLs into links. */
function RichText({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s]+|@[\p{L}\d_.-]+)/gu);
  return (
    <>
      {parts.map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noreferrer" className="text-amethyst-strong underline underline-offset-[3px]">
            {p}
          </a>
        ) : p.startsWith("@") ? (
          <span key={i} className="rounded bg-lavender/55 px-0.5 font-medium text-ink">
            {p}
          </span>
        ) : (
          p
        ),
      )}
    </>
  );
}

function StickerView({ id, animate }: { id: string; animate: boolean }) {
  const s = getSticker(id);
  if (!s) return <p className="text-[13px] italic text-ink-3">Stiker tidak tersedia</p>;
  return (
    <motion.img
      src={s.src}
      alt={`Stiker ${s.label}`}
      title={s.label}
      width={140}
      height={140}
      initial={animate ? { scale: 0.6, rotate: -6, opacity: 0 } : false}
      animate={{ scale: 1, rotate: 0, opacity: 1 }}
      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
      className="mt-1 size-[140px] object-contain"
    />
  );
}

export const MessageItem = memo(function MessageItem({
  message: m,
  grouped,
  animate,
  pending,
}: {
  message: MessageDTO;
  grouped: boolean;
  animate: boolean;
  pending?: boolean;
}) {
  if (m.kind === "system") {
    return (
      <p className="py-1.5 text-center text-[12px] text-ink-3">
        <span className="font-medium text-ink-2">{m.sender.name}</span> {m.body} · {formatTime(m.createdAt)}
      </p>
    );
  }

  return (
    <motion.div
      initial={animate ? { opacity: 0, y: 6 } : false}
      animate={{ opacity: pending ? 0.6 : 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className={`group flex gap-3 rounded-lg px-3 py-0.5 transition-colors hover:bg-paper/70 ${grouped ? "" : "mt-3"}`}
    >
      <div className="w-8 shrink-0 pt-0.5">
        {grouped ? (
          <span className="tabular invisible block pt-0.5 text-right text-[11px] text-ink-3 group-hover:visible">
            {formatTime(m.createdAt)}
          </span>
        ) : (
          <Avatar id={m.sender.id} name={m.sender.name} />
        )}
      </div>
      <div className="min-w-0 flex-1">
        {!grouped && (
          <div className="flex items-baseline gap-2">
            <span className="text-[14px] font-semibold text-ink">{m.sender.name}</span>
            <span className="tabular text-[12px] text-ink-3">{formatTime(m.createdAt)}</span>
          </div>
        )}
        {m.forwardedFrom && (
          <p className="mt-0.5 flex items-center gap-1 text-[12px] text-ink-2">
            <CornerUpRight className="size-3" aria-hidden />
            Diteruskan dari <span className="font-medium">{m.forwardedFrom.name}</span>
          </p>
        )}
        {m.kind === "sticker" ? (
          <StickerView id={m.body} animate={animate} />
        ) : m.body && (
          <p className="whitespace-pre-wrap break-words text-[15px] leading-[1.5] text-ink">
            <RichText text={m.body} />
          </p>
        )}
        {m.file && <FileCard file={m.file} roomId={m.roomId} />}
      </div>
    </motion.div>
  );
});
