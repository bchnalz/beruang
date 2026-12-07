"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, HardDrive, Loader2, Unplug } from "lucide-react";
import { api } from "@/lib/api";
import { formatShortDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toasts";

type Status = {
  configured: boolean;
  blob: boolean;
  drive: { email: string | null; connectedAt: string; folderId: string } | null;
};

const RESULT: Record<string, { tone: "ok" | "error"; text: string }> = {
  ok: { tone: "ok", text: "Google Drive terhubung. File baru disimpan di Drive." },
  denied: { tone: "error", text: "Akses ke Google Drive dibatalkan." },
  state: { tone: "error", text: "Sesi menghubungkan kedaluwarsa. Coba lagi." },
  error: { tone: "error", text: "Gagal menghubungkan Google Drive. Cek Client ID, secret, dan redirect URI." },
};

/** Where uploaded files are stored: Vercel Blob or the admin's Google Drive. */
export function StorageTab() {
  const toast = useToast();
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const load = useCallback(
    () =>
      api<Status>("/api/admin/drive")
        .then(setStatus)
        .catch(() => toast("error", "Gagal memuat status penyimpanan.")),
    [toast],
  );
  useEffect(() => {
    void load();
    const url = new URL(window.location.href);
    const r = RESULT[url.searchParams.get("drive") ?? ""];
    if (r) {
      toast(r.tone, r.text);
      url.searchParams.delete("drive");
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  }, [load, toast]);

  async function disconnect() {
    if (!confirm) return setConfirm(true);
    setBusy(true);
    try {
      await api("/api/admin/drive", { method: "DELETE" });
      toast("ok", "Google Drive diputus.");
      setConfirm(false);
      await load();
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "Gagal memutus Google Drive.");
    } finally {
      setBusy(false);
    }
  }

  if (!status) return <div className="h-48 animate-pulse rounded-xl bg-wash" />;
  const redirectUri = `${window.location.origin}/api/admin/drive/callback`;

  return (
    <section className="grid max-w-[760px] gap-5">
      <div className="rounded-xl border border-line bg-paper">
        <div className="flex items-start gap-4 border-b border-line bg-sage-wash px-5 py-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-sage text-night">
            <HardDrive className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[16px] font-semibold text-ink">Google Drive</h2>
            <p className="text-[14px] text-ink-2">
              File yang dikirim di chat disimpan di folder <b>Beruang</b> pada Google Drive Anda. Anggota tidak perlu
              akses Drive: unduhan tetap lewat aplikasi dengan cek ruangan yang sama.
            </p>
          </div>
        </div>
        <div className="px-5 py-4">
          {status.drive ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="flex items-center gap-2 text-[14px] text-ink">
                <CheckCircle2 className="size-4 text-sage-ink" aria-hidden />
                Terhubung{status.drive.email ? ` sebagai ${status.drive.email}` : ""} sejak{" "}
                {formatShortDate(status.drive.connectedAt)}
              </p>
              <div className="flex gap-2">
                <a
                  href={`https://drive.google.com/drive/folders/${status.drive.folderId}`}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex h-9 items-center gap-2 rounded-lg border border-line-strong bg-paper px-4 text-[14px] font-medium text-ink hover:bg-wash"
                >
                  <ExternalLink className="size-4" aria-hidden /> Buka folder
                </a>
                <Button variant={confirm ? "danger" : "secondary"} onClick={disconnect} disabled={busy}>
                  {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Unplug className="size-4" aria-hidden />}
                  {confirm ? "Yakin putuskan?" : "Putuskan"}
                </Button>
              </div>
            </div>
          ) : status.configured ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[14px] text-ink-2">Belum terhubung. Masuk dengan akun Google pemilik Drive.</p>
              <a
                href="/api/admin/drive/connect"
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-amethyst px-4 text-[14px] font-medium text-white hover:bg-amethyst-strong"
              >
                Hubungkan Google Drive
              </a>
            </div>
          ) : (
            <div className="space-y-2 text-[14px] text-ink-2">
              <p>
                Isi <code className="rounded bg-wash px-1">GOOGLE_CLIENT_ID</code> dan{" "}
                <code className="rounded bg-wash px-1">GOOGLE_CLIENT_SECRET</code> di Vercel, lalu redeploy. Langkahnya ada
                di README bagian Google Drive.
              </p>
              <p>
                Redirect URI yang didaftarkan di Google Cloud:{" "}
                <code className="break-all rounded bg-wash px-1 text-ink">{redirectUri}</code>
              </p>
            </div>
          )}
        </div>
      </div>

      <p className="text-[13px] text-ink-3">
        {status.drive
          ? "File lama yang dulu tersimpan di Vercel Blob tetap bisa diunduh selama token Blob masih ada."
          : status.blob
            ? "Saat ini file disimpan di Vercel Blob."
            : "Belum ada penyimpanan file: hubungkan Google Drive atau buat store Vercel Blob."}
        {status.drive && " Bila Drive diputus, file di Drive tidak bisa diunduh dari aplikasi sampai dihubungkan lagi."}
      </p>
    </section>
  );
}
