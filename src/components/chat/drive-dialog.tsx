"use client";

import { useState } from "react";
import { ExternalLink, Link2, Loader2 } from "lucide-react";
import { formatBytes } from "@/lib/format";
import { MAX_UPLOAD_BYTES } from "@/config/app";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export type TooLargeState = { roomId: string; roomName: string; files: { name: string; size: number }[] };

const DRIVE_URL = "https://drive.google.com/drive/my-drive";
const DRIVE_HOST = /^https:\/\/(drive|docs)\.google\.com\//i;

/**
 * Shown when a picked or dropped file is over the upload limit: the file goes
 * to Google Drive instead, and its share link is posted in the room.
 */
export function DriveDialog({
  state,
  onClose,
  onSend,
}: {
  state: TooLargeState | null;
  onClose: () => void;
  onSend: (roomId: string, body: string) => Promise<void>;
}) {
  return (
    <Dialog open={!!state} onClose={onClose} title="File terlalu besar" width={500}>
      {state && <DriveBody state={state} onClose={onClose} onSend={onSend} />}
    </Dialog>
  );
}

function DriveBody({
  state,
  onClose,
  onSend,
}: {
  state: TooLargeState;
  onClose: () => void;
  onSend: (roomId: string, body: string) => Promise<void>;
}) {
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const one = state.files.length === 1;
  const url = link.trim();
  const valid = DRIVE_HOST.test(url);

  async function send() {
    if (!valid) {
      setError("Tempel link dari Google Drive (drive.google.com atau docs.google.com).");
      return;
    }
    setBusy(true);
    setError(null);
    const names = state.files.map((f) => `${f.name} (${formatBytes(f.size)})`).join(", ");
    try {
      await onSend(state.roomId, `📁 ${names}\n${url}`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengirim link.");
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="border-b border-line bg-apricot/25 px-5 py-3">
        <p className="text-[14px] text-ink">
          Batas upload di {state.roomName} adalah <b>{formatBytes(MAX_UPLOAD_BYTES)}</b> per file.{" "}
          {one ? "File ini" : "File berikut"} sebaiknya dibagikan lewat link Google Drive.
        </p>
        <ul className="mt-2 space-y-1">
          {state.files.map((f) => (
            <li key={f.name} className="flex items-baseline justify-between gap-3 text-[13px]">
              <span className="truncate font-medium text-ink">{f.name}</span>
              <span className="tabular shrink-0 font-semibold text-apricot-ink">{formatBytes(f.size)}</span>
            </li>
          ))}
        </ul>
      </div>

      <ol className="space-y-4 px-5 pt-4 text-[14px] text-ink">
        <li className="flex gap-3">
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-sage text-[12px] font-semibold text-night">1</span>
          <div className="min-w-0 flex-1">
            <p>Upload ke Google Drive, lalu klik Bagikan dan salin link.</p>
            <p className="text-[13px] text-ink-2">Pastikan aksesnya &ldquo;Siapa saja yang memiliki link&rdquo; atau organisasi Anda.</p>
            <a
              href={DRIVE_URL}
              target="_blank"
              rel="noreferrer noopener"
              className="mt-2 inline-flex h-9 items-center gap-2 rounded-lg border border-line-strong bg-paper px-4 text-[14px] font-medium text-ink transition-colors hover:bg-wash"
            >
              <ExternalLink className="size-4" aria-hidden />
              Buka Google Drive
            </a>
          </div>
        </li>
        <li className="flex gap-3">
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-sage text-[12px] font-semibold text-night">2</span>
          <div className="min-w-0 flex-1">
            <label htmlFor="drive-link">Tempel link-nya di sini, kami kirim ke ruangan.</label>
            <div className="relative mt-2">
              <Link2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
              <input
                id="drive-link"
                value={link}
                onChange={(e) => {
                  setLink(e.target.value);
                  setError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void send();
                  }
                }}
                inputMode="url"
                placeholder="https://drive.google.com/file/d/…"
                className="h-9 w-full rounded-lg border border-line-strong bg-paper pl-9 pr-3 text-[14px] text-ink placeholder:text-ink-3 focus:border-amethyst focus:outline-none"
              />
            </div>
          </div>
        </li>
      </ol>

      {error && (
        <p role="alert" className="px-5 pt-3 text-[13px] text-danger">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2 px-5 py-4">
        <Button variant="ghost" onClick={onClose}>
          Nanti saja
        </Button>
        <Button onClick={send} disabled={!url || busy}>
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Kirim link
        </Button>
      </div>
    </div>
  );
}
