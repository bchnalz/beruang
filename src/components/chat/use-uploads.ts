"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
  /** Set once the bytes are in Blob: a retry then only re-creates the message. */
  pathname?: string;
  abort: AbortController;
}

/** Safe Blob pathname: keep the readable name, drop path separators. */
const cleanName = (name: string) => name.replace(/[\\/]/g, "_").slice(0, 180) || "file";

export function useUploads(opts: {
  meId: string;
  onSent: (m: MessageDTO) => void;
  onError: (text: string) => void;
  /** Files over the limit; without it they only raise onError. */
  onTooLarge?: (roomId: string, files: File[]) => void;
}) {
  const [items, setItems] = useState<UploadItem[]>([]);
  // What a retry needs: the File itself and the caption.
  const sources = useRef(new Map<string, { file: File; caption: string }>());
  const optsRef = useRef(opts);
  useEffect(() => {
    optsRef.current = opts;
  });

  const patch = (key: string, p: Partial<UploadItem>) =>
    setItems((list) => list.map((u) => (u.key === key ? { ...u, ...p } : u)));
  const remove = useCallback((key: string) => {
    sources.current.delete(key);
    setItems((list) => list.filter((u) => u.key !== key));
  }, []);

  const run = useCallback(
    async (key: string, roomId: string, file: File, caption: string, abort: AbortController, pathname?: string) => {
      try {
        let path = pathname;
        if (!path) {
          const blob = await upload(`${roomUploadPrefix(roomId, optsRef.current.meId)}${cleanName(file.name)}`, file, {
            access: "private",
            handleUploadUrl: "/api/upload",
            clientPayload: JSON.stringify({ roomId }),
            multipart: file.size > MULTIPART_THRESHOLD_BYTES,
            abortSignal: abort.signal,
            onUploadProgress: ({ percentage }) => patch(key, { progress: percentage / 100 }),
          });
          path = blob.pathname;
        }
        patch(key, { status: "saving", progress: 1, pathname: path });
        const { message } = await api<{ message: MessageDTO }>(`/api/rooms/${roomId}/messages`, {
          method: "POST",
          json: { kind: "file", pathname: path, name: file.name, caption },
        });
        remove(key);
        optsRef.current.onSent(message);
      } catch (err) {
        if (abort.signal.aborted) {
          remove(key);
          return;
        }
        const msg = err instanceof Error ? err.message : "Upload gagal.";
        patch(key, { status: "error", error: msg });
        optsRef.current.onError(`Gagal mengirim ${file.name}.`);
      }
    },
    [remove],
  );

  const start = useCallback(
    (roomId: string, fileList: File[], caption = "") => {
      const tooLarge = fileList.filter((f) => f.size > MAX_UPLOAD_BYTES);
      if (tooLarge.length) {
        const { onTooLarge, onError } = optsRef.current;
        if (onTooLarge) onTooLarge(roomId, tooLarge);
        else tooLarge.forEach((f) => onError(`${f.name} lebih dari ${formatBytes(MAX_UPLOAD_BYTES)}.`));
      }
      for (const file of fileList) {
        if (file.size > MAX_UPLOAD_BYTES) continue;
        const key = crypto.randomUUID();
        const abort = new AbortController();
        const cap = fileList.length === 1 ? caption : "";
        sources.current.set(key, { file, caption: cap });
        setItems((list) => [
          ...list,
          { key, roomId, name: file.name, size: file.size, progress: 0, status: "uploading", abort },
        ]);
        void run(key, roomId, file, cap, abort);
      }
    },
    [run],
  );

  /** Try again; skips the upload when the bytes already reached Blob. */
  const retry = useCallback(
    (key: string) => {
      const src = sources.current.get(key);
      const item = items.find((u) => u.key === key);
      if (!src || !item) return;
      const abort = new AbortController();
      patch(key, { status: item.pathname ? "saving" : "uploading", error: undefined, progress: item.pathname ? 1 : 0, abort });
      void run(key, item.roomId, src.file, src.caption, abort, item.pathname);
    },
    [items, run],
  );

  return { items, start, dismiss: remove, retry };
}
