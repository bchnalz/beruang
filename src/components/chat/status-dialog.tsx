"use client";

import { useState } from "react";
import { BellRing, Loader2, Moon, Volume2 } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toasts";
import type { PushStatus } from "@/lib/push-client";
import { chime, setSoundEnabled, showLocalNotification, soundEnabled } from "@/lib/notify-client";
import { useChat } from "./context";

const PRESETS = ["Sedang rapat", "Istirahat", "Di luar kantor", "Kerja dari rumah", "Sedang fokus"];

const PUSH_TEXT: Record<PushStatus, string> = {
  on: "Aktif di browser ini. Notifikasi tetap muncul walau tab Beruang ditutup.",
  off: "Belum aktif di browser ini.",
  denied: "Diblokir oleh browser. Izinkan notifikasi untuk situs ini di pengaturan browser, lalu coba lagi.",
  unsupported: "Browser ini tidak mendukung push notification.",
  "disabled-server":
    "Push belum diaktifkan admin server. Notifikasi tetap muncul selama Beruang terbuka (boleh di tab belakang).",
};

export function StatusDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Status dan notifikasi" width={460}>
      {open && <StatusBody onClose={onClose} />}
    </Dialog>
  );
}

function StatusBody({ onClose }: { onClose: () => void }) {
  const { myStatus, setMyStatus, pushState, togglePush } = useChat();
  const toast = useToast();
  const [text, setText] = useState(myStatus.statusText ?? "");
  const [busy, setBusy] = useState<"save" | "push" | "dnd" | null>(null);
  const [sound, setSound] = useState(soundEnabled);

  async function testNotification() {
    chime(true);
    if (!("Notification" in window)) {
      toast("error", "Browser ini tidak mendukung notifikasi.");
      return;
    }
    const perm = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
    if (perm !== "granted") {
      toast("error", "Notifikasi diblokir. Izinkan notifikasi untuk situs ini di pengaturan browser.");
      return;
    }
    const ok = await showLocalNotification({
      title: "Tes notifikasi",
      body: "Kalau ini muncul dan berbunyi, notifikasi sudah siap.",
      roomId: "",
      onClick: () => {},
    });
    if (!ok) toast("error", "Gagal menampilkan notifikasi.");
  }

  async function save(statusText: string | null) {
    setBusy("save");
    try {
      await setMyStatus({ statusText });
      toast("ok", statusText ? "Status disimpan" : "Status dihapus");
      onClose();
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "Gagal menyimpan status.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5 px-5 py-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save(text.trim() || null);
        }}
      >
        <label htmlFor="status-text" className="mb-1.5 block text-[13px] font-medium text-ink-2">
          Status
        </label>
        <input
          id="status-text"
          value={text}
          maxLength={80}
          onChange={(e) => setText(e.target.value)}
          placeholder="Contoh: Sedang rapat sampai 14.00"
          className="h-10 w-full rounded-lg border border-line-strong bg-paper px-3 text-[15px] text-ink placeholder:text-ink-3 focus:border-amethyst focus:outline-none"
        />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setText(p)}
              className="h-7 rounded-full border border-line bg-paper px-2.5 text-[12px] text-ink-2 hover:border-line-strong hover:text-ink"
            >
              {p}
            </button>
          ))}
        </div>
        <div className="mt-3 flex justify-end gap-2">
          {myStatus.statusText && (
            <Button type="button" variant="ghost" onClick={() => save(null)} disabled={busy === "save"}>
              Hapus status
            </Button>
          )}
          <Button type="submit" disabled={busy === "save"}>
            {busy === "save" && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Simpan status
          </Button>
        </div>
      </form>

      <div className="flex items-start gap-3 border-t border-line pt-4">
        <Moon className="mt-0.5 size-4 shrink-0 text-ink-2" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-medium text-ink">Jangan ganggu</p>
          <p className="text-[13px] text-ink-2">Tanpa push notification dan bunyi sampai dimatikan lagi.</p>
        </div>
        <Toggle
          label="Jangan ganggu"
          on={myStatus.dnd}
          busy={busy === "dnd"}
          onChange={async () => {
            setBusy("dnd");
            try {
              await setMyStatus({ dnd: !myStatus.dnd });
            } catch (err) {
              toast("error", err instanceof Error ? err.message : "Gagal menyimpan.");
            } finally {
              setBusy(null);
            }
          }}
        />
      </div>

      <div className="flex items-start gap-3 border-t border-line pt-4">
        <BellRing className="mt-0.5 size-4 shrink-0 text-ink-2" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-medium text-ink">Push notification</p>
          <p className="text-[13px] text-ink-2">{PUSH_TEXT[pushState]}</p>
          <p className="mt-1 text-[12px] text-ink-3">
            Pesan langsung selalu memberi tahu. Di ruangan: hanya saat @username atau @semua, kecuali diatur lain
            lewat ikon lonceng di atas ruangan.
          </p>
        </div>
        {(pushState === "on" || pushState === "off") && (
          <Toggle
            label="Push notification"
            on={pushState === "on"}
            busy={busy === "push"}
            onChange={async () => {
              setBusy("push");
              try {
                const next = await togglePush();
                if (next === "denied") toast("error", "Notifikasi diblokir oleh browser.");
              } catch {
                toast("error", "Gagal mengubah push notification.");
              } finally {
                setBusy(null);
              }
            }}
          />
        )}
      </div>

      <div className="flex items-start gap-3 border-t border-line pt-4">
        <Volume2 className="mt-0.5 size-4 shrink-0 text-ink-2" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-medium text-ink">Bunyi notifikasi</p>
          <p className="text-[13px] text-ink-2">Bunyi pendek saat pesan baru masuk di browser ini.</p>
          <button
            type="button"
            onClick={() => void testNotification()}
            className="mt-2 h-7 rounded-full border border-line bg-paper px-2.5 text-[12px] text-ink-2 hover:border-line-strong hover:text-ink"
          >
            Tes notifikasi
          </button>
        </div>
        <Toggle
          label="Bunyi notifikasi"
          on={sound}
          onChange={() => {
            setSoundEnabled(!sound);
            setSound(!sound);
            if (!sound) chime(true);
          }}
        />
      </div>
    </div>
  );
}

function Toggle(props: { label: string; on: boolean; busy?: boolean; onChange: () => void }) {
  return (
    <button
      role="switch"
      aria-checked={props.on}
      aria-label={props.label}
      disabled={props.busy}
      onClick={props.onChange}
      className="relative h-6 w-10 shrink-0 rounded-full bg-line-strong transition-colors aria-checked:bg-amethyst disabled:opacity-60"
    >
      <span
        className={`absolute top-0.5 size-5 rounded-full bg-paper shadow transition-[left] duration-150 ${
          props.on ? "left-[18px]" : "left-0.5"
        }`}
      />
    </button>
  );
}
