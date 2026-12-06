"use client";

import { useCallback, useState } from "react";
import { upload } from "@vercel/blob/client";
import { MAX_UPLOAD_BYTES, MULTIPART_THRESHOLD_BYTES } from "@/config/app";
import { api } from "@/lib/api";
import { formatBytes } from "@/lib/format";
import type { MessageDTO } from "@/lib/types";
import { roomUploadPrefix } from "@/lib/uploads";

export interface UploadItem {
  key: string;
  roomId: string;
  name: string;
  size: number;
  progress: number; // 0..1
  status: "uploading" | "saving" | "error";
  error?: string;
  abort: AbortController;
}

/** Safe Blob pathname: keep the readable name, drop path separators. */
const cleanName = (name: string) => name.replace(/[\\/]/g, "_").slice(0, 180) || "file";

export function useUploads(opts: {
  meId: string;
  onSent: (m: MessageDTO) => void;
  onError: (text: string) => void;
}) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const patch = (key: string, p: Partial<UploadItem>) =>
    setItems((list) => list.map((u) => (u.key === key ? { ...u, ...p } : u)));
  const remove = (key: string) => setItems((list) => list.filter((u) => u.key !== key));

  const start = useCallback(
    (roomId: string, fileList: File[], caption = "") => {
      for (const file of fileList) {
        if (file.size > MAX_UPLOAD_BYTES) {
          opts.onError(`${file.name} lebih dari ${formatBytes(MAX_UPLOAD_BYTES)}.`);
          continue;
        }
        const key = crypto.randomUUID();
        const abort = new AbortController();
        setItems((list) => [
          ...list,
          { key, roomId, name: file.name, size: file.size, progress: 0, status: "uploading", abort },
        ]);
        (async () => {
          try {
            const blob = await upload(`${roomUploadPrefix(roomId, opts.meId)}${cleanName(file.name)}`, file, {
              access: "private",
              handleUploadUrl: "/api/upload",
              clientPayload: JSON.stringify({ roomId }),
              multipart: file.size > MULTIPART_THRESHOLD_BYTES,
              abortSignal: abort.signal,
              onUploadProgress: ({ percentage }) => patch(key, { progress: percentage / 100 }),
            });
            patch(key, { status: "saving", progress: 1 });
            const { message } = await api<{ message: MessageDTO }>(`/api/rooms/${roomId}/messages`, {
              method: "POST",
              json: { kind: "file", pathname: blob.pathname, name: file.name, caption: fileList.length === 1 ? caption : "" },
            });
            remove(key);
            opts.onSent(message);
          } catch (err) {
            if (abort.signal.aborted) {
              remove(key);
              return;
            }
            const msg = err instanceof Error ? err.message : "Upload gagal.";
            patch(key, { status: "error", error: msg });
            opts.onError(`Gagal mengirim ${file.name}.`);
          }
        })();
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [opts.meId],
  );

  return { items, start, dismiss: remove };
}
