"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowDown, ChevronLeft, FileText, Bell, BellOff, BellRing, Hash, Lock, Paperclip, Reply, Smile, PanelRight, SendHorizontal, UserPlus, X, RotateCcw } from "lucide-react";
import { formatBytes, formatDay } from "@/lib/format";
import type { MessageDTO, NotifyLevel, RoomSummary, UserLite } from "@/lib/types";
import { api } from "@/lib/api";
import { PRESENCE_LABEL } from "@/components/ui/avatar";
import { Avatar } from "@/components/ui/avatar";
import { useToast } from "@/components/ui/toasts";
import { useChat } from "./context";
import { MessageItem } from "./message-item";
import { FileGlyph } from "./file-card";
import { MembersDialog } from "./members-dialog";
import { StickerPicker } from "./sticker-picker";
import { isCoarseNow, useIsMobile } from "@/lib/use-media";

const GROUP_MS = 5 * 60 * 1000;

type Pending = { clientId: string; body: string; failed: boolean; replyTo: MessageDTO | null };

export function RoomView({ room }: { room: RoomSummary }) {
  const { me, messages, hasMore, loadOlder, uploads, dismissUpload, retryUpload, sendFiles, sendText, sendSticker, toggleFilePanel, filePanelOpen, openForward, replyingTo, setReplyingTo, presenceOf, statusOf, closeRoom } = useChat();
  const reply = replyingTo[room.id] ?? null;
  const toast = useToast();
  const list = messages[room.id];
  const roomUploads = uploads.filter((u) => u.roomId === room.id);
  const [pending, setPending] = useState<Pending[]>([]);
  const [dragging, setDragging] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const [showJump, setShowJump] = useState(false);
  // Only messages that arrive after the room opened get an entrance animation.
  const [openedAt] = useState(() => Date.now());
  const loadingOlder = useRef(false);

  // Keep pinned to the bottom when new messages arrive, unless the user scrolled up.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (stick.current) el.scrollTop = el.scrollHeight;
  }, [list?.length, pending.length, roomUploads.length, list]);

  const onScroll = useCallback(async () => {
    const el = scroller.current;
    if (!el) return;
    const fromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    stick.current = fromBottom < 80;
    setShowJump(fromBottom > 400);
    if (el.scrollTop < 120 && hasMore[room.id] && !loadingOlder.current) {
      loadingOlder.current = true;
      const prevHeight = el.scrollHeight;
      try {
        await loadOlder(room.id);
        requestAnimationFrame(() => {
          el.scrollTop += el.scrollHeight - prevHeight;
        });
      } finally {
        loadingOlder.current = false;
      }
    }
  }, [hasMore, loadOlder, room.id]);

  const send = useCallback(
    async (body: string, replyTo: MessageDTO | null, clientId = crypto.randomUUID()) => {
      stick.current = true;
      setReplyingTo(room.id, null);
      setPending((p) => [...p.filter((x) => x.clientId !== clientId), { clientId, body, failed: false, replyTo }]);
      try {
        await sendText(room.id, body, replyTo?.id);
        setPending((p) => p.filter((x) => x.clientId !== clientId));
      } catch (err) {
        setPending((p) => p.map((x) => (x.clientId === clientId ? { ...x, failed: true } : x)));
        toast("error", err instanceof Error ? err.message : "Pesan gagal terkirim.");
      }
    },
    [room.id, sendText, toast, setReplyingTo],
  );

  // Shift+F forwards the newest file in this room.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input,textarea,[contenteditable]")) return;
      if (e.shiftKey && e.key.toLowerCase() === "f") {
        const last = [...(list ?? [])].reverse().find((m) => m.file && !m.file.deleted);
        if (last?.file) {
          e.preventDefault();
          openForward(last.file, room.id, null);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [list, openForward, room.id]);

  const Icon = room.isPrivate ? Lock : Hash;

  return (
    <section
      className="relative flex min-w-0 flex-1 flex-col bg-cream"
      onDragEnter={(e) => e.dataTransfer.types.includes("Files") && setDragging(true)}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const files = [...e.dataTransfer.files];
        if (files.length) {
          stick.current = true;
          sendFiles(room.id, files);
        }
      }}
    >
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-lavender bg-header px-5 max-md:h-16 max-md:gap-2 max-md:border-b-0 max-md:bg-linear-to-r max-md:from-lavender/95 max-md:to-dust/95 max-md:px-3 max-md:shadow-[0_6px_18px_-12px_rgba(67,54,79,0.5)]">
        <button
          onClick={closeRoom}
          aria-label="Kembali ke daftar ruangan"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-white text-night shadow-sm transition-transform active:scale-90 md:hidden"
        >
          <ChevronLeft className="size-[22px]" />
        </button>
        {room.isDirect && room.peer ? (
          <Avatar id={room.peer.id} name={room.peer.name} size={28} presence={presenceOf(room.peer.id)} />
        ) : (
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-amethyst text-white max-md:hidden"><Icon className="size-4" aria-hidden /></span>
        )}
        <div className="min-w-0 flex-1 max-md:pl-1">
          <h1 className="truncate text-[16px] font-semibold text-ink max-md:text-[18px] max-md:font-extrabold max-md:text-night">{room.name}</h1>
          {room.isDirect && room.peer ? (
            <PeerLine
              presence={presenceOf(room.peer.id)}
              status={statusOf(room.peer)}
            />
          ) : (
            room.description && <p className="truncate text-[12px] text-ink-2">{room.description}</p>
          )}
        </div>
        <NotifyMenu room={room} />
        {!room.isDirect && (
          <button
            onClick={() => setMembersOpen(true)}
            aria-label="Anggota"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-ink-2 transition-colors hover:bg-lavender/70 hover:text-ink max-md:size-10 max-md:justify-center max-md:rounded-full max-md:px-0"
          >
            <UserPlus className="size-4 max-md:size-5" aria-hidden /> <span className="max-md:hidden">Anggota</span>
          </button>
        )}
        <button
          onClick={toggleFilePanel}
          aria-pressed={filePanelOpen}
          title="Panel file (Ctrl+.)"
          aria-label="File ruangan"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-ink-2 transition-colors hover:bg-lavender/70 hover:text-ink aria-pressed:bg-amethyst aria-pressed:text-white max-md:size-10 max-md:justify-center max-md:rounded-full max-md:bg-white max-md:px-0 max-md:text-sage-ink max-md:shadow-sm"
        >
          <PanelRight className="size-4 max-md:hidden" aria-hidden /> <FileText className="size-5 md:hidden" aria-hidden /> <span className="max-md:hidden">File</span>
        </button>
      </header>

      <div ref={scroller} onScroll={onScroll} className="relative flex-1 overflow-y-auto overscroll-contain px-2 pb-4 pt-2 max-md:px-0">
        {!list ? (
          <MessageSkeleton />
        ) : (
          <>
            {!hasMore[room.id] && <RoomIntro room={room} empty={list.length === 0} />}
            <div role="log" aria-live="polite" aria-relevant="additions" aria-label={`Pesan di ${room.name}`}>
              <MessageList list={list} openedAt={openedAt} />
            </div>
            {pending.map((p) => (
              <div key={p.clientId} className="relative">
                <MessageItem
                  message={{
                    id: p.clientId,
                    seq: Number.MAX_SAFE_INTEGER,
                    roomId: room.id,
                    kind: "text",
                    body: p.body,
                    createdAt: new Date().toISOString(),
                    editedAt: null,
                    sender: me,
                    file: null,
                    forwardedFrom: null,
                    replyTo: p.replyTo
                      ? {
                          id: p.replyTo.id,
                          sender: { id: p.replyTo.sender.id, name: p.replyTo.sender.name },
                          kind: p.replyTo.kind,
                          body: p.replyTo.body.slice(0, 160),
                          fileName: p.replyTo.file?.name ?? null,
                        }
                      : null,
                    reactions: [],
                  }}
                  grouped={false}
                  animate
                  pending={!p.failed}
                />
                {p.failed && (
                  <div className="ml-14 flex items-center gap-2 text-[12px] text-danger">
                    Gagal terkirim.
                    <button onClick={() => send(p.body, p.replyTo, p.clientId)} className="inline-flex items-center gap-1 font-medium underline underline-offset-2">
                      <RotateCcw className="size-3" /> Kirim ulang
                    </button>
                    <button onClick={() => setPending((x) => x.filter((y) => y.clientId !== p.clientId))} className="text-ink-2 underline underline-offset-2">
                      Hapus
                    </button>
                  </div>
                )}
              </div>
            ))}
          </>
        )}
        <AnimatePresence initial={false}>
          {roomUploads.map((u) => (
            <motion.div
              key={u.key}
              layout
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="ml-14 mt-2 flex w-[380px] max-w-[calc(100%-4.5rem)] items-center gap-3 rounded-xl border border-line bg-cream/60 p-2.5 max-md:ml-auto max-md:mr-3 max-md:max-w-[85%]"
            >
              <FileGlyph file={{ contentType: "", name: u.name }} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-medium text-ink">{u.name}</p>
                {u.status === "error" ? (
                  <p className="flex items-center gap-2 text-[12px] text-danger">
                    <span className="truncate">{u.error ?? "Gagal."}</span>
                    <button
                      onClick={() => retryUpload(u.key)}
                      className="inline-flex shrink-0 items-center gap-1 font-medium underline underline-offset-2"
                    >
                      <RotateCcw className="size-3" aria-hidden /> Coba lagi
                    </button>
                  </p>
                ) : (
                  <>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line">
                      <motion.div
                        className="h-full rounded-full bg-apricot"
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.max(4, u.progress * 100)}%` }}
                        transition={{ duration: 0.25, ease: "easeOut" }}
                      />
                    </div>
                    <p className="tabular mt-1 text-[12px] text-ink-2">
                      {u.status === "saving" ? "Menyimpan…" : `${Math.round(u.progress * 100)}% dari ${formatBytes(u.size)}`}
                    </p>
                  </>
                )}
              </div>
              <button
                onClick={() => (u.status === "error" ? dismissUpload(u.key) : u.abort.abort())}
                aria-label={u.status === "error" ? "Tutup" : `Batalkan upload ${u.name}`}
                className="grid size-7 place-items-center rounded-md text-ink-3 transition-colors hover:bg-wash hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {showJump && (
          <motion.button
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8, transition: { duration: 0.12 } }}
            onClick={() => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" })}
            className="absolute bottom-24 right-6 inline-flex max-md:bottom-20 max-md:right-3 h-8 items-center gap-1.5 rounded-full border border-line bg-paper px-3 text-[13px] font-medium text-ink shadow-[0_4px_12px_-4px_rgba(45,36,54,0.2)]"
          >
            <ArrowDown className="size-3.5" /> Pesan terbaru
          </motion.button>
        )}
      </AnimatePresence>

      <Composer room={room} reply={reply} onCancelReply={() => setReplyingTo(room.id, null)} onSend={(body) => send(body, reply)} onSticker={async (id) => {
        stick.current = true;
        setReplyingTo(room.id, null);
        try {
          await sendSticker(room.id, id, reply?.id);
        } catch (err) {
          toast("error", err instanceof Error ? err.message : "Stiker gagal terkirim.");
        }
      }} onFiles={(files, caption) => {
        stick.current = true;
        sendFiles(room.id, files, caption);
      }} />

      <AnimatePresence>
        {dragging && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            transition={{ duration: 0.15 }}
            className="pointer-events-none absolute inset-3 z-10 grid place-items-center rounded-2xl border-2 border-dashed border-amethyst bg-dust/70"
          >
            <motion.p
              initial={{ scale: 0.97 }}
              animate={{ scale: 1 }}
              className="text-[17px] font-semibold text-ink"
            >
              Lepas untuk mengirim ke {room.name}
            </motion.p>
          </motion.div>
        )}
      </AnimatePresence>

      <MembersDialog room={room} open={membersOpen} onClose={() => setMembersOpen(false)} />
    </section>
  );
}

function MessageList({ list, openedAt }: { list: MessageDTO[]; openedAt: number }) {
  const { me } = useChat();
  // Messenger style: the status line ("Terkirim", "Dibaca") sits under my latest message only.
  const lastMine = list.findLast((m) => m.sender.id === me.id && m.kind !== "system")?.id;
  return (
    <>
      {list.map((m, i) => {
        const prev = list[i - 1];
        const day = formatDay(m.createdAt);
        const showDay = !prev || formatDay(prev.createdAt) !== day;
        const grouped =
          !showDay &&
          !!prev &&
          prev.kind !== "system" &&
          m.kind !== "system" &&
          prev.sender.id === m.sender.id &&
          !m.forwardedFrom &&
          !m.replyTo &&
          new Date(m.createdAt).getTime() - new Date(prev.createdAt).getTime() < GROUP_MS;
        return (
          <Fragment key={m.id}>
            {showDay && (
              <div className="sticky top-0 z-[1] my-3 flex justify-center">
                <span className="rounded-full bg-dust px-3 py-0.5 text-[12px] font-semibold text-night shadow-[0_1px_2px_rgba(45,36,54,0.08)]">
                  {day}
                </span>
              </div>
            )}
            <MessageItem
              message={m}
              grouped={grouped}
              animate={new Date(m.createdAt).getTime() > openedAt}
              showStatus={m.id === lastMine}
            />
          </Fragment>
        );
      })}
    </>
  );
}

function RoomIntro({ room, empty }: { room: RoomSummary; empty: boolean }) {
  return (
    <div className="px-4 pb-4 pt-10 max-md:pt-6">
      <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-amethyst-strong max-md:text-[19px]">
        {room.isDirect ? room.name : `Selamat datang di ${room.name}`}
      </h2>
      <p className="mt-1 max-w-[60ch] text-[14px] text-ink-2">
        {empty
          ? "Tarik file ke sini atau tekan ikon klip untuk mengirim. File yang sudah dikirim bisa diteruskan ke ruangan lain tanpa upload ulang."
          : "Ini awal riwayat ruangan."}
      </p>
    </div>
  );
}

function MessageSkeleton() {
  return (
    <div className="space-y-5 px-3 pt-6" aria-label="Memuat pesan">
      {[220, 320, 180, 280].map((w, i) => (
        <div key={i} className="flex gap-3">
          <div className="size-8 animate-pulse rounded-full bg-wash" />
          <div className="space-y-2">
            <div className="h-3 w-24 animate-pulse rounded bg-wash" />
            <div className="h-3 animate-pulse rounded bg-wash" style={{ width: w }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function PeerLine({ presence, status }: { presence: ReturnType<ReturnType<typeof useChat>["presenceOf"]>; status: string | null }) {
  const parts = [presence ? PRESENCE_LABEL[presence] : null, status].filter(Boolean);
  if (!parts.length) return null;
  return <p className="truncate text-[12px] text-ink-2">{parts.join(" · ")}</p>;
}

const NOTIFY_OPTIONS: { v: NotifyLevel; label: string; hint: string }[] = [
  { v: "all", label: "Semua pesan", hint: "Notifikasi untuk setiap pesan" },
  { v: "mention", label: "Hanya mention", hint: "Saat @username atau @semua" },
  { v: "none", label: "Bisukan", hint: "Tanpa notifikasi dan bunyi" },
];

function NotifyMenu({ room }: { room: RoomSummary }) {
  const { setNotify } = useChat();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", close);
    };
  }, [open]);
  // DMs always notify unless muted, so "mention" reads as "all" there.
  const options = room.isDirect ? NOTIFY_OPTIONS.filter((o) => o.v !== "mention") : NOTIFY_OPTIONS;
  const current = room.isDirect && room.notify === "mention" ? "all" : room.notify;
  const Icon = current === "none" ? BellOff : current === "all" ? BellRing : Bell;
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Notifikasi: ${NOTIFY_OPTIONS.find((o) => o.v === current)?.label}`}
        title="Notifikasi ruangan ini"
        className="grid size-8 place-items-center rounded-lg text-ink-2 transition-colors hover:bg-lavender/70 hover:text-ink aria-expanded:bg-lavender max-md:size-10 max-md:rounded-full"
      >
        <Icon className="size-4" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-10 z-20 w-[240px] max-md:top-12 rounded-xl border border-line bg-paper p-1 shadow-[0_8px_24px_-8px_rgba(45,36,54,0.25)]">
          {options.map((o) => (
            <button
              key={o.v}
              role="menuitemradio"
              aria-checked={current === o.v}
              onClick={async () => {
                setOpen(false);
                try {
                  await setNotify(room.id, o.v);
                } catch (err) {
                  toast("error", err instanceof Error ? err.message : "Gagal menyimpan.");
                }
              }}
              className="block w-full rounded-lg px-3 py-2 text-left hover:bg-wash aria-checked:bg-lavender/40"
            >
              <span className="block text-[14px] font-medium text-ink">{o.label}</span>
              <span className="block text-[12px] text-ink-2">{o.hint}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function replySnippet(m: { kind: MessageDTO["kind"]; body: string; fileName?: string | null }) {
  if (m.kind === "sticker") return "Stiker";
  if (m.fileName) return m.body ? `${m.fileName} · ${m.body}` : m.fileName;
  return m.body;
}

function Composer({
  room,
  reply,
  onCancelReply,
  onSend,
  onSticker,
  onFiles,
}: {
  room: RoomSummary;
  reply: MessageDTO | null;
  onCancelReply: () => void;
  onSend: (body: string) => void;
  onSticker: (id: string) => void;
  onFiles: (files: File[], caption: string) => void;
}) {
  const [text, setText] = useState("");
  const [stickersOpen, setStickersOpen] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const mention = useMentionPicker(room, text, input);
  const mobile = useIsMobile();

  // Phones: opening a room must not throw up the keyboard; replying does focus.
  useEffect(() => {
    if (!isCoarseNow() || reply) input.current?.focus();
  }, [room.id, reply]);

  // Ctrl/Cmd+U opens the file picker.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "u") {
        e.preventDefault();
        fileInput.current?.click();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Auto-grow up to ~8 lines.
  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [text]);

  const submit = () => {
    const body = text.trim();
    if (!body) return;
    onSend(body);
    setText("");
  };

  return (
    <div className="composer-pad relative shrink-0 px-5 pb-5 max-md:px-2.5 max-md:pb-[max(10px,env(safe-area-inset-bottom))] max-md:pt-1.5">
      {reply && (
        <div className="mb-[-6px] flex items-center gap-2 rounded-t-xl border border-b-0 border-line-strong bg-wash px-3 pb-3 pt-2 text-[13px] max-md:mx-1 max-md:rounded-t-2xl">
          <Reply className="size-3.5 shrink-0 text-amethyst" aria-hidden />
          <span className="min-w-0 flex-1 truncate text-ink-2">
            Membalas <span className="font-medium text-ink">{reply.sender.name}</span>:{" "}
            {replySnippet({ kind: reply.kind, body: reply.body, fileName: reply.file?.name })}
          </span>
          <button
            onClick={onCancelReply}
            aria-label="Batal membalas"
            className="grid size-6 shrink-0 place-items-center max-md:size-8 rounded-md text-ink-3 hover:bg-paper hover:text-ink"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}
      {mention.open && (
        <MentionList
          items={mention.items}
          active={mention.active}
          onPick={(u) => mention.pick(u, setText)}
        />
      )}
      <div className="relative flex items-end gap-2 rounded-xl border border-amethyst/35 bg-paper p-2 max-md:gap-1 max-md:rounded-[28px] max-md:border-0 max-md:bg-white max-md:p-1.5 max-md:shadow-[0_10px_30px_-10px_rgba(67,54,79,0.45)] max-md:ring-1 max-md:ring-amethyst/15 shadow-[0_1px_2px_rgba(45,36,54,0.05)] transition-[border-color,box-shadow] duration-150 focus-within:border-amethyst focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--lavender)_55%,transparent)]">
        <button
          onClick={() => fileInput.current?.click()}
          aria-label="Lampirkan file"
          title="Lampirkan file (Ctrl+U)"
          className="grid size-9 shrink-0 place-items-center rounded-lg text-ink-2 transition-colors hover:bg-wash hover:text-ink max-md:size-10 max-md:rounded-full"
        >
          <Paperclip className="size-[18px]" />
        </button>
        <button
          data-sticker-toggle
          onClick={() => setStickersOpen((o) => !o)}
          aria-label="Stiker"
          aria-expanded={stickersOpen}
          title="Stiker"
          className="grid size-9 shrink-0 place-items-center rounded-lg text-ink-2 transition-colors hover:bg-wash hover:text-ink aria-expanded:bg-lavender/45 aria-expanded:text-ink max-md:size-10 max-md:rounded-full max-md:bg-lavender/55 max-md:text-amethyst-strong max-md:aria-expanded:bg-apricot max-md:aria-expanded:text-night"
        >
          <Smile className="size-[18px]" />
        </button>
        <StickerPicker
          open={stickersOpen}
          onClose={() => setStickersOpen(false)}
          onPick={(id) => {
            setStickersOpen(false);
            onSticker(id);
            // Phones: focusing here throws the keyboard up right after a sticker,
            // and iOS can leave the composer stranded mid-screen when it goes.
            if (!isCoarseNow()) input.current?.focus();
          }}
        />
        <input
          ref={fileInput}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            if (files.length) {
              onFiles(files, text.trim());
              setText("");
            }
            e.target.value = "";
          }}
        />
        <textarea
          ref={input}
          rows={1}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            mention.track(e.target);
          }}
          onSelect={(e) => mention.track(e.currentTarget)}
          onKeyDown={(e) => {
            if (mention.onKeyDown(e, setText)) return;
            // On a touch keyboard Enter is a new line; the send button sends (as in WhatsApp).
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && !isCoarseNow()) {
              e.preventDefault();
              submit();
            } else if (e.key === "Escape" && reply) {
              onCancelReply();
            }
          }}
          onPaste={(e) => {
            const files = [...e.clipboardData.files];
            if (files.length) {
              e.preventDefault();
              onFiles(files, text.trim());
              setText("");
            }
          }}
          // A phone has no room for the room name: a wrapped placeholder makes the bar two lines tall.
          placeholder={mobile ? "Tulis pesan" : `Tulis pesan ke ${room.name}`}
          enterKeyHint="enter"
          aria-label={`Tulis pesan ke ${room.name}`}
          className="max-h-[200px] min-h-9 min-w-0 flex-1 resize-none bg-transparent py-2 max-md:max-h-[132px] max-md:px-1 focus-visible:outline-none text-[15px] leading-[1.45] text-ink placeholder:text-ink-3 focus:outline-none"
        />
        <motion.button
          onClick={submit}
          disabled={!text.trim()}
          aria-label="Kirim"
          whileTap={{ scale: 0.92 }}
          className="grid size-9 shrink-0 place-items-center rounded-lg bg-amethyst text-white transition-colors hover:bg-amethyst-strong disabled:bg-line disabled:text-ink-3 max-md:size-10 max-md:rounded-full"
        >
          <SendHorizontal className="size-[18px]" />
        </motion.button>
      </div>
      <p className="mt-1.5 px-1 text-[12px] text-ink-3 max-md:hidden">
        Enter untuk kirim, Shift+Enter baris baru. Tempel atau tarik file untuk mengirimnya.
      </p>
    </div>
  );
}


type MentionItem = { id: string; name: string; username: string };

const EVERYONE: MentionItem = { id: "@semua", name: "Semua anggota ruangan", username: "semua" };

/** "@" autocomplete: suggests room members by name or username, plus @semua. */
function useMentionPicker(room: RoomSummary, text: string, input: React.RefObject<HTMLTextAreaElement | null>) {
  const [query, setQuery] = useState<{ q: string; start: number } | null>(null);
  const [members, setMembers] = useState<MentionItem[] | null>(null);
  const [active, setActive] = useState(0);
  const loading = useRef(false);

  const track = (el: HTMLTextAreaElement) => {
    const upto = el.value.slice(0, el.selectionStart ?? el.value.length);
    const m = upto.match(/(^|\s)@([\p{L}\d._-]{0,32})$/u);
    if (!m) return setQuery(null);
    setQuery({ q: m[2].toLowerCase(), start: upto.length - m[2].length - 1 });
    setActive(0);
    if (!members && !loading.current) {
      loading.current = true;
      api<{ members: (UserLite & { role: string })[] }>(`/api/rooms/${room.id}/members`)
        .then((r) =>
          setMembers(r.members.filter((u) => u.username).map((u) => ({ id: u.id, name: u.name, username: u.username! }))),
        )
        .catch(() => setMembers([]))
        .finally(() => (loading.current = false));
    }
  };

  const items = useMemo(() => {
    if (!query) return [];
    const list = [...(room.isDirect ? [] : [EVERYONE]), ...(members ?? [])];
    return list
      .filter((u) => u.username.startsWith(query.q) || u.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(query.q)))
      .slice(0, 6);
  }, [query, members, room.isDirect]);

  const pick = (u: MentionItem, setText: (t: string) => void) => {
    if (!query) return;
    const el = input.current;
    const caret = el?.selectionStart ?? text.length;
    const next = `${text.slice(0, query.start)}@${u.username} ${text.slice(caret)}`;
    setText(next);
    setQuery(null);
    const pos = query.start + u.username.length + 2;
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(pos, pos);
    });
  };

  const onKeyDown = (e: React.KeyboardEvent, setText: (t: string) => void) => {
    if (!query || !items.length) return false;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (a + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length);
      return true;
    }
    if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      pick(items[active] ?? items[0], setText);
      return true;
    }
    if (e.key === "Escape") {
      setQuery(null);
      return true;
    }
    return false;
  };

  return { open: Boolean(query && items.length), items, active, track, pick, onKeyDown };
}

function MentionList({ items, active, onPick }: { items: MentionItem[]; active: number; onPick: (u: MentionItem) => void }) {
  return (
    <ul
      role="listbox"
      aria-label="Sebut orang"
      className="absolute bottom-full left-5 z-20 mb-1 w-[360px] max-w-[calc(100%-1rem)] overflow-hidden max-md:left-2 rounded-xl border border-line bg-paper p-1 shadow-[0_8px_24px_-8px_rgba(45,36,54,0.25)]"
    >
      {items.map((u, i) => (
        <li key={u.id} role="option" aria-selected={i === active}>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              onPick(u);
            }}
            className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left ${i === active ? "bg-lavender/45" : "hover:bg-wash"}`}
          >
            <span className="text-[14px] font-medium text-ink">@{u.username}</span>
            <span className="truncate text-[13px] text-ink-2">{u.name}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
