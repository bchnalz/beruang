"use client";

import { memo, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { CornerUpRight, Pencil, Reply, SmilePlus, Trash2 } from "lucide-react";
import { useChat } from "./context";
import { useToast } from "@/components/ui/toasts";
import { REACTION_EMOJI } from "@/lib/reactions";
import { formatTime } from "@/lib/format";
import type { MessageDTO } from "@/lib/types";
import { Avatar, nameTone } from "@/components/ui/avatar";
import { FileCard } from "./file-card";
import { getSticker } from "@/config/stickers";
import { MessageSheet } from "./message-sheet";
import { useLongPress } from "./use-long-press";
import { messagePerms } from "./message-perms";
import { ReadTicks, readState, statusLine } from "./read-ticks";

const TOKEN = /(https?:\/\/[^\s<>"]+|(?<![\p{L}\d_.@])@[a-z0-9][a-z0-9._-]*[a-z0-9_])/giu;

/** Highlight @mentions and turn URLs into links (email addresses stay plain). */
function RichText({ text }: { text: string }) {
  const parts = text.split(TOKEN);
  return (
    <>
      {parts.map((p, i) => {
        if (/^https?:\/\//i.test(p)) {
          // Trailing punctuation usually ends the sentence, not the URL.
          const m = p.match(/^([^]*?)([.,;:!?)\]]+)?$/)!;
          return (
            <span key={i}>
              <a href={m[1]} target="_blank" rel="noreferrer noopener" className="text-amethyst-strong underline underline-offset-[3px]">
                {m[1]}
              </a>
              {m[2]}
            </span>
          );
        }
        return i % 2 === 1 && p.startsWith("@") ? (
          <span key={i} className="rounded bg-apricot/45 px-0.5 font-medium text-ink">
            {p}
          </span>
        ) : (
          p
        );
      })}
    </>
  );
}

const toolBtn = "grid size-7 place-items-center rounded-md text-ink-2 hover:bg-wash hover:text-ink";

function MessageActions({ m, onEdit, mine }: { m: MessageDTO; onEdit: () => void; mine: boolean }) {
  const { isAdmin, activeRoom, deleteMessage, setReplyingTo, toggleReaction } = useChat();
  const toast = useToast();
  const [armed, setArmed] = useState(false);
  const [picking, setPicking] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);
  const [now] = useState(() => Date.now());
  const { canEdit, canDelete } = messagePerms(m, mine, { isAdmin, activeRoom }, now);
  return (
    <div
      className={`absolute -top-4 ${mine ? "right-full mr-1" : "left-full ml-1"} z-[2] items-center gap-0.5 rounded-lg border border-line bg-paper p-0.5 shadow-[0_2px_8px_-4px_rgba(45,36,54,0.25)] group-focus-within:flex group-hover:flex ${picking ? "flex" : "hidden"} pointer-coarse:hidden!`}
      onMouseLeave={() => setPicking(false)}
    >
      {picking ? (
        REACTION_EMOJI.map((e) => (
          <button
            key={e}
            onClick={async () => {
              setPicking(false);
              try {
                await toggleReaction(m, e);
              } catch (err) {
                toast("error", err instanceof Error ? err.message : "Gagal memberi reaksi.");
              }
            }}
            aria-label={`Reaksi ${e}`}
            className="grid size-7 place-items-center rounded-md text-[16px] transition-transform hover:scale-125 hover:bg-wash"
          >
            {e}
          </button>
        ))
      ) : (
        <>
          <button onClick={() => setPicking(true)} aria-label="Beri reaksi" title="Reaksi" className={toolBtn}>
            <SmilePlus className="size-3.5" />
          </button>
          <button onClick={() => setReplyingTo(m.roomId, m)} aria-label="Balas pesan" title="Balas" className={toolBtn}>
            <Reply className="size-3.5" />
          </button>
        </>
      )}
      {!picking && canEdit && (
        <button
          onClick={onEdit}
          aria-label={m.kind === "file" ? "Edit keterangan" : "Edit pesan"}
          title="Edit"
          className="grid size-7 place-items-center rounded-md text-ink-2 hover:bg-wash hover:text-ink"
        >
          <Pencil className="size-3.5" />
        </button>
      )}
      {!picking && canDelete && (
        <button
          onClick={async () => {
            if (!armed) return setArmed(true);
            try {
              await deleteMessage(m.id);
            } catch (err) {
              setArmed(false);
              toast("error", err instanceof Error ? err.message : "Gagal menghapus pesan.");
            }
          }}
          aria-label={armed ? "Klik lagi untuk menghapus" : "Hapus pesan"}
          title={m.file ? "Hapus (file ikut terhapus jika tidak ada di ruangan lain)" : "Hapus"}
          className={`inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-[12px] font-medium ${
            armed ? "bg-danger text-white" : "text-ink-2 hover:bg-wash hover:text-danger"
          }`}
        >
          <Trash2 className="size-3.5" />
          {armed && "Hapus?"}
        </button>
      )}
    </div>
  );
}

function EditBox({ m, onDone }: { m: MessageDTO; onDone: () => void }) {
  const { editMessage } = useChat();
  const toast = useToast();
  const [text, setText] = useState(m.body);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);
  async function save() {
    const body = text.trim();
    if (body === m.body.trim()) return onDone();
    if (!body && m.kind === "text") return toast("error", "Pesan tidak boleh kosong. Hapus saja jika tidak perlu.");
    setBusy(true);
    try {
      await editMessage(m.id, body);
      onDone();
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "Gagal menyimpan.");
      setBusy(false);
    }
  }
  return (
    <div className="mt-1">
      <textarea
        ref={ref}
        value={text}
        rows={Math.min(8, text.split("\n").length + 1)}
        disabled={busy}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onDone();
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            void save();
          }
        }}
        aria-label="Edit pesan"
        className="w-full resize-none rounded-lg border border-amethyst bg-paper px-3 py-2 text-[15px] leading-[1.5] text-ink focus:outline-none"
      />
      <p className="text-[12px] text-ink-3">Enter untuk simpan, Esc untuk batal.</p>
    </div>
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

function ReplyQuote({ reply }: { reply: NonNullable<MessageDTO["replyTo"]> }) {
  const toast = useToast();
  const text =
    reply.kind === "sticker"
      ? "Stiker"
      : reply.fileName
        ? reply.body
          ? `${reply.fileName} · ${reply.body}`
          : reply.fileName
        : reply.body;
  return (
    <button
      onClick={() => {
        const el = document.getElementById(`msg-${reply.id}`);
        if (!el) return toast("ok", "Pesan aslinya ada di riwayat yang lebih lama. Gulir ke atas untuk memuatnya.");
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.add("flash");
        setTimeout(() => el.classList.remove("flash"), 1200);
      }}
      className="mt-1 flex w-full max-w-[560px] items-baseline gap-1.5 rounded-md border-l-2 border-amethyst bg-black/[0.05] px-2 py-1 text-left text-[13px] hover:bg-wash"
    >
      <span className="shrink-0 font-medium text-ink">{reply.sender.name}</span>
      <span className="truncate text-ink-2">{text}</span>
    </button>
  );
}

function Reactions({ m }: { m: MessageDTO }) {
  const { me, toggleReaction } = useChat();
  const toast = useToast();
  if (!m.reactions.length) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {m.reactions.map((r) => {
        const mine = r.users.some((u) => u.id === me.id);
        const names = r.users.map((u) => (u.id === me.id ? "Anda" : u.name)).join(", ");
        return (
          <button
            key={r.emoji}
            onClick={() =>
              toggleReaction(m, r.emoji).catch((err) =>
                toast("error", err instanceof Error ? err.message : "Gagal memberi reaksi."),
              )
            }
            aria-pressed={mine}
            aria-label={`${r.emoji} ${r.users.length}: ${names}`}
            title={names}
            className="inline-flex h-6 items-center gap-1 rounded-full border border-line bg-paper px-2 text-[13px] transition-colors hover:border-line-strong aria-pressed:border-amethyst aria-pressed:bg-lavender/45"
          >
            <span>{r.emoji}</span>
            <span className="tabular text-[12px] font-medium text-ink-2">{r.users.length}</span>
          </button>
        );
      })}
    </div>
  );
}

export const MessageItem = memo(function MessageItem({
  message: m,
  grouped,
  animate,
  pending,
  showStatus,
}: {
  message: MessageDTO;
  grouped: boolean;
  animate: boolean;
  pending?: boolean;
  /** My latest message: the "Terkirim" / "Dibaca" line under it. */
  showStatus?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [held, setHeld] = useState(false);
  const { me, reads, activeRoom } = useChat();
  // Touch: hold a bubble for its menu (reply, react, copy, forward, edit, delete).
  const longPress = useLongPress(() => !pending && !editing && setHeld(true));
  if (m.kind === "system") {
    return (
      <p className="py-1.5 text-center text-[12px] text-ink-3">
        <span className="font-medium text-ink-2">{m.sender.name}</span> {m.body} · {formatTime(m.createdAt)}
      </p>
    );
  }

  const mine = m.sender.id === me.id;
  const sticker = m.kind === "sticker";
  const showText = !sticker && !editing && !!m.body;
  // Time sits inside the bubble's last line (WhatsApp style) unless a file card ends the bubble.
  const timeInline = showText && !m.file;
  const read = readState(m, reads[m.roomId]);
  const time = (
    <span className={`tabular inline-flex items-center gap-1 whitespace-nowrap text-[11px] ${mine ? "text-ink-2" : "text-ink-3"}`}>
      {m.editedAt && "diedit · "}
      {formatTime(m.createdAt)}
      {mine && <ReadTicks state={read} pending={pending} />}
    </span>
  );
  const tone = mine ? "bg-header" : "bg-paper";

  return (
    <motion.div
      initial={animate ? { opacity: 0, y: 6, scale: 0.98 } : false}
      animate={{ opacity: pending ? 0.6 : 1, y: 0, scale: 1 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      id={pending ? undefined : `msg-${m.id}`}
      className={`group relative flex gap-2 rounded-lg px-3 ${mine ? "flex-row-reverse" : ""} ${grouped ? "mt-0.5" : "mt-3"} ${held ? "msg-held" : ""} max-md:rounded-none max-md:px-3 max-md:py-px`}
    >
      {!mine && (
        <div className="w-8 shrink-0 pt-0.5">{!grouped && <Avatar id={m.sender.id} name={m.sender.name} />}</div>
      )}
      <div className={`flex min-w-0 max-w-[min(680px,78%)] flex-col max-md:max-w-[84%] ${mine ? "items-end" : "items-start"}`}>
        <div
          {...longPress}
          className={`relative min-w-[88px] max-w-full no-callout ${
            sticker
              ? ""
              : `${tone} rounded-2xl px-3 pb-1.5 pt-1.5 shadow-[0_1px_2px_rgba(45,36,54,0.16)] ${
                  grouped ? "" : mine ? "rounded-tr-[4px] max-md:rounded-tr-2xl max-md:rounded-br-md" : "rounded-tl-[4px] max-md:rounded-tl-2xl max-md:rounded-bl-md"
                }`
          }`}
        >
          {!sticker && !grouped && (
            <span
              aria-hidden
              className={`absolute top-0 h-3 w-2.5 max-md:hidden ${tone} ${
                mine ? "-right-2 [clip-path:polygon(0_0,100%_0,0_100%)]" : "-left-2 [clip-path:polygon(0_0,100%_0,100%_100%)]"
              }`}
            />
          )}
          {!pending && !editing && <MessageActions m={m} onEdit={() => setEditing(true)} mine={mine} />}
          {!mine && !grouped && (
            <span className={`block text-[13px] font-semibold ${nameTone(m.sender.id)}`}>{m.sender.name}</span>
          )}
          {m.forwardedFrom && (
            <p className="mt-0.5 flex items-center gap-1 text-[12px] italic text-ink-2">
              <CornerUpRight className="size-3" aria-hidden />
              Diteruskan dari <span className="font-medium not-italic">{m.forwardedFrom.name}</span>
            </p>
          )}
          {m.replyTo && <ReplyQuote reply={m.replyTo} />}
          {sticker ? (
            <StickerView id={m.body} animate={animate} />
          ) : editing ? (
            <EditBox m={m} onDone={() => setEditing(false)} />
          ) : (
            showText && (
              <p className="whitespace-pre-wrap break-words text-[15px] leading-[1.45] text-ink">
                <RichText text={m.body} />
                {timeInline && (
                  <span aria-hidden className={`inline-block ${m.editedAt ? (mine ? "w-[112px]" : "w-[92px]") : mine ? "w-[64px]" : "w-[44px]"}`} />
                )}
              </p>
            )
          )}
          {m.file && <FileCard file={m.file} roomId={m.roomId} />}
          {timeInline ? (
            <span className="absolute bottom-1 right-2.5">{time}</span>
          ) : (
            !editing && <div className={`mt-0.5 flex ${sticker && !mine ? "justify-start" : "justify-end"}`}>{time}</div>
          )}
        </div>
        <Reactions m={m} />
        {mine && showStatus && !pending && (
          <p
            data-testid="read-status"
            className={`mt-0.5 px-1 text-[11px] font-medium ${read.level === "all" ? "text-tick-read" : "text-ink-3"}`}
          >
            {statusLine(read, !!activeRoom?.isDirect)}
          </p>
        )}
      </div>
      {held && <MessageSheet m={m} mine={mine} onClose={() => setHeld(false)} onEdit={() => setEditing(true)} />}
    </motion.div>
  );
});
