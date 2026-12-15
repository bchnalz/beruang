"use client";

import { useState } from "react";
import { Copy, Download, Forward, Pencil, Reply, Trash2 } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toasts";
import { REACTION_EMOJI } from "@/lib/reactions";
import { formatTime } from "@/lib/format";
import type { MessageDTO } from "@/lib/types";
import { getSticker } from "@/config/stickers";
import { useChat } from "./context";
import { downloadUrl } from "./file-card";
import { messagePerms } from "./message-perms";
import { ReadTicks, readLabel, readState } from "./read-ticks";

/** The long-press menu of a message on a phone: the hover toolbar's actions, plus copy, forward and download. */
export function MessageSheet({
  m,
  mine,
  onClose,
  onEdit,
}: {
  m: MessageDTO;
  mine: boolean;
  onClose: () => void;
  onEdit: () => void;
}) {
  const { me, reads, isAdmin, activeRoom, deleteMessage, setReplyingTo, toggleReaction, openForward } = useChat();
  const toast = useToast();
  const [now] = useState(() => Date.now());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [open, setOpen] = useState(true);
  const { canEdit, canDelete } = messagePerms(m, mine, { isAdmin, activeRoom }, now);
  const file = m.file && !m.file.deleted ? m.file : null;

  // Let the sheet slide away before the parent drops it.
  const close = () => {
    setOpen(false);
    setTimeout(onClose, 200);
  };
  const run = (fn: () => void | Promise<void>) => async () => {
    close();
    try {
      await fn();
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "Gagal.");
    }
  };

  const preview =
    m.kind === "sticker" ? `Stiker ${getSticker(m.body)?.label ?? ""}`.trim() : m.body || m.file?.name || "";

  return (
    <Sheet open={open} onClose={close} title={undefined}>
      <div className="px-4 pb-1 pt-1">
        <p className="text-[12px] text-ink-3">
          {mine ? "Anda" : m.sender.name} · {formatTime(m.createdAt)}
        </p>
        <p className="mt-0.5 line-clamp-2 text-[14px] text-ink-2">{preview}</p>
        {mine && <ReadInfo state={readState(m, reads[m.roomId])} group={!activeRoom?.isDirect} />}
      </div>

      <div className="flex justify-between gap-1 px-3 py-2.5" role="group" aria-label="Beri reaksi">
        {REACTION_EMOJI.map((e) => {
          const picked = m.reactions.some((r) => r.emoji === e && r.users.some((u) => u.id === me.id));
          return (
            <button
              key={e}
              onClick={run(() => toggleReaction(m, e))}
              aria-label={`Reaksi ${e}`}
              aria-pressed={picked}
              className="grid size-10 place-items-center rounded-full bg-wash text-[21px] transition-transform active:scale-90 aria-pressed:bg-lavender"
            >
              {e}
            </button>
          );
        })}
      </div>

      <ul className="mx-3 mb-1 overflow-hidden rounded-2xl bg-cream">
        <Item icon={Reply} label="Balas" onClick={run(() => setReplyingTo(m.roomId, m))} />
        {m.kind === "text" && m.body && (
          <Item
            icon={Copy}
            label="Salin teks"
            onClick={run(async () => {
              await navigator.clipboard.writeText(m.body);
              toast("ok", "Teks disalin");
            })}
          />
        )}
        {file && (
          <Item
            icon={Forward}
            label="Teruskan file ke ruangan lain"
            tone="amethyst"
            onClick={run(() => openForward(file, m.roomId, document.getElementById(`msg-${m.id}`)?.getBoundingClientRect() ?? null))}
          />
        )}
        {file && <Item icon={Download} label="Unduh file" href={downloadUrl(file.id)} onClick={close} />}
        {canEdit && <Item icon={Pencil} label={m.kind === "file" ? "Edit keterangan" : "Edit pesan"} onClick={run(onEdit)} />}
        {canDelete &&
          (confirmDelete ? (
            <li className="flex items-center gap-2 border-t border-line px-4 py-2.5">
              <span className="flex-1 text-[14px] text-danger">
                {m.file ? "Hapus pesan? File ikut terhapus jika tidak ada di ruangan lain." : "Hapus pesan ini?"}
              </span>
              <button onClick={() => setConfirmDelete(false)} className="h-9 rounded-lg px-3 text-[14px] font-medium text-ink-2">
                Batal
              </button>
              <button
                onClick={run(() => deleteMessage(m.id))}
                className="h-9 rounded-lg bg-danger px-3 text-[14px] font-semibold text-white"
              >
                Hapus
              </button>
            </li>
          ) : (
            <Item icon={Trash2} label="Hapus pesan" tone="danger" onClick={() => setConfirmDelete(true)} />
          ))}
      </ul>
    </Sheet>
  );
}

/** Who has read my message: in a group, by name. */
function ReadInfo({ state, group }: { state: ReturnType<typeof readState>; group: boolean }) {
  const names = (list: typeof state.readers) => list.map((r) => r.name).join(", ");
  return (
    <div className="mt-1.5 text-[13px] text-ink-2">
      <p className="flex items-center gap-1.5">
        <ReadTicks state={state} />
        {readLabel(state)}
      </p>
      {group && state.readers.length > 0 && (
        <p className="mt-0.5 line-clamp-2">
          <span className="font-medium text-ink">Dibaca:</span> {names(state.readers)}
        </p>
      )}
      {group && state.readers.length > 0 && state.unread.length > 0 && (
        <p className="mt-0.5 line-clamp-2">
          <span className="font-medium text-ink">Belum:</span> {names(state.unread)}
        </p>
      )}
    </div>
  );
}

function Item({
  icon: Icon,
  label,
  onClick,
  href,
  tone,
}: {
  icon: typeof Reply;
  label: string;
  onClick: () => void;
  href?: string;
  tone?: "danger" | "amethyst";
}) {
  const cls = `flex h-[52px] w-full items-center gap-3.5 px-4 text-left text-[16px] active:bg-wash ${
    tone === "danger" ? "text-danger" : tone === "amethyst" ? "font-medium text-amethyst-strong" : "text-ink"
  }`;
  const inner = (
    <>
      <Icon className="size-5 shrink-0" aria-hidden />
      {label}
    </>
  );
  return (
    <li className="border-t border-line first:border-t-0">
      {href ? (
        <a href={href} onClick={onClick} className={cls}>
          {inner}
        </a>
      ) : (
        <button onClick={onClick} className={cls}>
          {inner}
        </button>
      )}
    </li>
  );
}
