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
  /** Set once the bytes are stored: a retry then only re-creates the message. */
  stored?: Stored;
  abort: AbortController;
}

type Stored = { pathname: string } | { uploadId: string };

/** PUT one chunk with upload progress (fetch has none for request bodies). */
function putChunk(url: string, body: Blob, signal: AbortSignal, onProgress: (sent: number) => void) {
  return new Promise<{ received: number; done: boolean }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("content-type", "application/octet-stream");
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => {
      let data: { received?: number; done?: boolean; error?: string } = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve({ received: data.received ?? 0, done: Boolean(data.done) });
      else reject(new Error(data.error ?? "Upload gagal."));
    };
    xhr.onerror = () => reject(new Error("Koneksi terputus saat upload."));
    xhr.onabort = () => reject(new DOMException("Aborted", "AbortError"));
    signal.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(body);
  });
}

/** Upload to Google Drive through /api/uploads, in order, chunk by chunk. */
async function uploadToDrive(
  uploadId: string,
  chunkSize: number,
  file: File,
  signal: AbortSignal,
  onProgress: (fraction: number) => void,
) {
  let offset = 0;
  while (offset < file.size) {
    const end = Math.min(offset + chunkSize, file.size);
    const base = offset;
    const res = await putChunk(`/api/uploads/${uploadId}?offset=${offset}`, file.slice(offset, end), signal, (sent) =>
      onProgress((base + sent) / file.size),
    );
    offset = res.received;
    if (res.done) return;
  }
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
    async (key: string, roomId: string, file: File, caption: string, abort: AbortController, stored?: Stored) => {
      try {
        let ref = stored;
        if (!ref) {
          const target = await api<{ backend: "blob" } | { backend: "gdrive"; uploadId: string; chunkSize: number }>(
            "/api/uploads",
            { method: "POST", json: { roomId, name: file.name, size: file.size, contentType: file.type } },
          );
          if (target.backend === "gdrive") {
            await uploadToDrive(target.uploadId, target.chunkSize, file, abort.signal, (p) => patch(key, { progress: p }));
            ref = { uploadId: target.uploadId };
          }
        }
        if (!ref) {
          const blob = await upload(`${roomUploadPrefix(roomId, optsRef.current.meId)}${cleanName(file.name)}`, file, {
            access: "private",
            handleUploadUrl: "/api/upload",
            clientPayload: JSON.stringify({ roomId }),
            multipart: file.size > MULTIPART_THRESHOLD_BYTES,
            abortSignal: abort.signal,
            onUploadProgress: ({ percentage }) => patch(key, { progress: percentage / 100 }),
          });
          ref = { pathname: blob.pathname };
        }
        patch(key, { status: "saving", progress: 1, stored: ref });
        const { message } = await api<{ message: MessageDTO }>(`/api/rooms/${roomId}/messages`, {
          method: "POST",
          json: { kind: "file", ...ref, name: file.name, caption },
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
      patch(key, { status: item.stored ? "saving" : "uploading", error: undefined, progress: item.stored ? 1 : 0, abort });
      void run(key, item.roomId, src.file, src.caption, abort, item.stored);
    },
    [items, run],
  );

  return { items, start, dismiss: remove, retry };
}
