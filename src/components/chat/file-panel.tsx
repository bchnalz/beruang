"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Download, Forward } from "lucide-react";
import { api } from "@/lib/api";
import { FILE_KIND_LABEL, fileKind, formatBytes, formatShortDate, type FileKind } from "@/lib/format";
import type { RoomFileDTO } from "@/lib/types";
import { useChat } from "./context";
import { downloadUrl, FileGlyph } from "./file-card";
import { Sheet } from "@/components/ui/sheet";
import { useIsMobile } from "@/lib/use-media";

type Sort = "baru" | "nama" | "ukuran";

export function FilePanel() {
  const { activeRoom, filePanelOpen, messages, openForward, closeFilePanel } = useChat();
  const mobile = useIsMobile();
  const [loaded, setLoaded] = useState<{ roomId: string; files: RoomFileDTO[] } | null>(null);
  const [kind, setKind] = useState<FileKind | "all">("all");
  const [sort, setSort] = useState<Sort>("baru");
  const roomId = activeRoom?.id;
  const fileCount = roomId ? (messages[roomId] ?? []).filter((m) => m.file).length : 0;

  // Refetch when the room changes or a new file message lands.
  useEffect(() => {
    if (!roomId || !filePanelOpen) return;
    let live = true;
    api<{ files: RoomFileDTO[] }>(`/api/rooms/${roomId}/files`)
      .then((r) => live && setLoaded({ roomId, files: r.files }))
      .catch(() => live && setLoaded({ roomId, files: [] }));
    return () => {
      live = false;
    };
  }, [roomId, filePanelOpen, fileCount]);

  const files = loaded && loaded.roomId === roomId ? loaded.files : null;

  const kinds = useMemo(() => {
    const set = new Set((files ?? []).map((f) => fileKind(f.contentType, f.name)));
    return [...set];
  }, [files]);

  const shown = useMemo(() => {
    const list = (files ?? []).filter((f) => kind === "all" || fileKind(f.contentType, f.name) === kind);
    if (sort === "nama") return [...list].sort((a, b) => a.name.localeCompare(b.name, "id"));
    if (sort === "ukuran") return [...list].sort((a, b) => b.sizeBytes - a.sizeBytes);
    return list;
  }, [files, kind, sort]);

  const sortSelect = (
    <select
      value={sort}
      onChange={(e) => setSort(e.target.value as Sort)}
      aria-label="Urutkan file"
      className="h-7 rounded-md border border-sage-ink/30 pointer-coarse:h-9 bg-sage-wash px-1.5 text-[12px] text-night focus:border-night focus:outline-none"
    >
      <option value="baru">Terbaru</option>
      <option value="nama">Nama</option>
      <option value="ukuran">Ukuran</option>
    </select>
  );
  const list = (
    <>
      {kinds.length > 1 && (
        <div className="flex flex-wrap gap-1.5 px-4 pt-3 max-md:flex-nowrap max-md:overflow-x-auto max-md:pb-1">
          {(["all", ...kinds] as const).map((k) => (
            <button
              key={k}
              onClick={() => setKind(k)}
              aria-pressed={kind === k}
              className="h-7 shrink-0 rounded-full border border-sage/50 pointer-coarse:h-9 pointer-coarse:px-3.5 pointer-coarse:text-[13px] bg-paper px-2.5 text-[12px] font-medium text-sage-ink transition-colors hover:border-sage aria-pressed:border-sage-ink aria-pressed:bg-sage-ink aria-pressed:text-white"
            >
              {k === "all" ? "Semua" : FILE_KIND_LABEL[k]}
            </button>
          ))}
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-2 py-2">
        {files === null ? (
          <div className="space-y-2 px-2 pt-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-sage/25" />
            ))}
          </div>
        ) : shown.length === 0 ? (
          <p className="px-3 pt-4 text-[13px] leading-relaxed text-ink-2">
            Belum ada file di ruangan ini. File yang dikirim atau diteruskan ke sini akan terkumpul di panel ini.
          </p>
        ) : (
          <ul>
            {shown.map((f) => (
              <PanelRow key={f.messageId} file={f} onForward={(rect) => roomId && openForward(f, roomId, rect)} />
            ))}
          </ul>
        )}
      </div>
    </>
  );

  // Phone: the file list is a sheet over the chat, not a column beside it.
  if (mobile) {
    return (
      <Sheet open={filePanelOpen && !!activeRoom} onClose={closeFilePanel} title="File ruangan" tone="sage" tall headerExtra={sortSelect}>
        <div className="flex h-full flex-col">{list}</div>
      </Sheet>
    );
  }

  return (
    <AnimatePresence initial={false}>
      {filePanelOpen && activeRoom && (
        <motion.aside
          key="files"
          initial={{ width: 0, opacity: 0 }}
          animate={{ width: 320, opacity: 1 }}
          exit={{ width: 0, opacity: 0, transition: { duration: 0.16 } }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="shrink-0 overflow-hidden border-l border-sage/40 bg-sage-wash"
          aria-label="File di ruangan ini"
        >
          <div className="flex h-full w-[320px] flex-col">
            <div className="flex h-14 shrink-0 items-center justify-between bg-sage px-4">
              <h2 className="text-[15px] font-semibold text-night">File ruangan</h2>
              {sortSelect}
            </div>

            {list}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

function PanelRow({ file, onForward }: { file: RoomFileDTO; onForward: (r: DOMRect | null) => void }) {
  const ref = useRef<HTMLLIElement>(null);
  return (
    <li ref={ref} className="group flex items-center gap-2.5 rounded-lg px-2 py-2 transition-colors hover:bg-paper hover:shadow-[0_1px_2px_rgba(45,36,54,0.06)]">
      <FileGlyph file={file} size={32} />
      <div className="min-w-0 flex-1">
        <a
          href={downloadUrl(file.id, true)}
          target="_blank"
          rel="noreferrer"
          title={file.name}
          className="block truncate text-[13px] font-medium text-ink underline-offset-[3px] hover:underline"
        >
          {file.name}
        </a>
        <p className="tabular truncate text-[12px] text-ink-2">
          {formatBytes(file.sizeBytes)} · {file.sharedBy.name.split(" ")[0]} · {formatShortDate(file.sharedAt)}
        </p>
      </div>
      <div className="flex opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100">
        <a
          href={downloadUrl(file.id)}
          aria-label={`Unduh ${file.name}`}
          className="grid size-7 pointer-coarse:size-10 place-items-center rounded-md text-ink-2 hover:bg-sage/25 hover:text-ink"
        >
          <Download className="size-3.5" />
        </a>
        <button
          onClick={() => onForward(ref.current?.getBoundingClientRect() ?? null)}
          aria-label={`Teruskan ${file.name}`}
          className="grid size-7 pointer-coarse:size-10 place-items-center rounded-md text-amethyst-strong hover:bg-lavender/45"
        >
          <Forward className="size-3.5" />
        </button>
      </div>
    </li>
  );
}
