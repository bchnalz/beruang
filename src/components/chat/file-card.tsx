"use client";

import { useRef } from "react";
import {
  Download,
  File as FileIcon,
  FileArchive,
  FileAudio,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Forward,
} from "lucide-react";
import { fileKind, formatBytes, type FileKind } from "@/lib/format";
import type { FileDTO } from "@/lib/types";
import { useChat } from "./context";

const icons: Record<FileKind, typeof FileIcon> = {
  image: FileImage,
  video: FileVideo,
  audio: FileAudio,
  pdf: FileText,
  doc: FileText,
  sheet: FileSpreadsheet,
  archive: FileArchive,
  other: FileIcon,
};

export const downloadUrl = (id: string, inline = false) =>
  `/api/files/${id}/download${inline ? "?inline=1" : ""}`;

export function FileGlyph({ file, size = 36 }: { file: Pick<FileDTO, "contentType" | "name">; size?: number }) {
  const kind = fileKind(file.contentType, file.name);
  const Icon = icons[kind];
  const tone =
    kind === "image" || kind === "video"
      ? "bg-dust text-ink"
      : kind === "sheet"
        ? "bg-sage/35 text-sage-ink"
        : kind === "archive"
          ? "bg-apricot/35 text-apricot-ink"
          : "bg-lavender/60 text-ink";
  return (
    <span style={{ width: size, height: size }} className={`grid shrink-0 place-items-center rounded-lg ${tone}`}>
      <Icon style={{ width: size * 0.5, height: size * 0.5 }} aria-hidden />
    </span>
  );
}

export function FileCard({ file, roomId }: { file: FileDTO; roomId: string }) {
  const { openForward } = useChat();
  const ref = useRef<HTMLDivElement>(null);
  const kind = fileKind(file.contentType, file.name);

  if (file.deleted) {
    return (
      <div className="mt-1 flex w-[380px] max-w-full items-center gap-3 rounded-xl border border-dashed border-line bg-paper/60 p-2.5">
        <FileGlyph file={file} />
        <div className="min-w-0">
          <p className="truncate text-[14px] text-ink-3 line-through" title={file.name}>
            {file.name}
          </p>
          <p className="text-[12px] text-ink-3">File sudah dihapus dari penyimpanan</p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={ref}
      className="group/file mt-1 w-[380px] max-w-full overflow-hidden rounded-xl border border-line bg-paper transition-[border-color,box-shadow] duration-150 hover:border-line-strong hover:shadow-[0_2px_8px_-4px_rgba(45,36,54,0.18)]"
    >
      {kind === "image" && (
        <a href={downloadUrl(file.id, true)} target="_blank" rel="noreferrer" className="block bg-wash">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={downloadUrl(file.id, true)}
            alt={file.name}
            loading="lazy"
            className="max-h-[260px] w-full object-contain"
          />
        </a>
      )}
      <div className="flex items-center gap-3 p-2.5">
        <FileGlyph file={file} />
        <div className="min-w-0 flex-1">
          <a
            href={downloadUrl(file.id, true)}
            target="_blank"
            rel="noreferrer"
            className="block truncate text-[14px] font-medium text-ink underline-offset-[3px] hover:underline"
            title={file.name}
          >
            {file.name}
          </a>
          <p className="tabular text-[12px] text-ink-2">{formatBytes(file.sizeBytes)}</p>
        </div>
        <div className="flex items-center gap-0.5">
          <a
            href={downloadUrl(file.id)}
            aria-label={`Unduh ${file.name}`}
            title="Unduh"
            className="grid size-8 place-items-center rounded-lg text-ink-2 transition-colors hover:bg-wash hover:text-ink"
          >
            <Download className="size-4" />
          </a>
          <button
            onClick={() => openForward(file, roomId, ref.current?.getBoundingClientRect() ?? null)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-amethyst-strong transition-colors hover:bg-lavender/45"
            title="Teruskan ke ruangan lain (Shift+F)"
          >
            <Forward className="size-4" aria-hidden />
            Teruskan
          </button>
        </div>
      </div>
    </div>
  );
}
