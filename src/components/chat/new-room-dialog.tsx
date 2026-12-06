"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { useToast } from "@/components/ui/toasts";
import { UserPicker, useDirectory } from "./user-picker";

export function NewRoomDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title="Buat ruangan" width={520}>
      <NewRoomForm onClose={onClose} onCreated={onCreated} />
    </Dialog>
  );
}

function NewRoomForm({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const toast = useToast();
  const users = useDirectory(true);
  const [isPrivate, setPrivate] = useState(false);
  const [members, setMembers] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const { roomId } = await api<{ roomId: string }>("/api/rooms", {
        method: "POST",
        json: {
          name: String(fd.get("name") ?? ""),
          description: String(fd.get("description") ?? "") || undefined,
          isPrivate,
          memberIds: members,
        },
      });
      toast("ok", "Ruangan dibuat");
      onClose();
      onCreated(roomId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat ruangan.");
    } finally {
      setBusy(false);
    }
  }

  return (
      <form onSubmit={onSubmit} className="space-y-4 px-5 py-4">
        <Field label="Nama ruangan" name="name" required maxLength={80} placeholder="mis. Keuangan, Proyek Alfa" />
        <Field label="Deskripsi (opsional)" name="description" maxLength={280} />

        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium text-ink-2">Siapa yang bisa bergabung</legend>
          <div className="grid grid-cols-2 gap-2">
            {[
              { v: false, t: "Publik", d: "Semua orang bisa menemukan dan bergabung." },
              { v: true, t: "Privat", d: "Hanya orang yang diundang." },
            ].map((o) => (
              <button
                type="button"
                key={o.t}
                aria-pressed={isPrivate === o.v}
                onClick={() => setPrivate(o.v)}
                className="rounded-lg border border-line bg-paper p-3 text-left transition-colors hover:border-line-strong aria-pressed:border-amethyst aria-pressed:bg-lavender/35"
              >
                <span className="block text-[14px] font-medium text-ink">{o.t}</span>
                <span className="mt-0.5 block text-[12px] leading-snug text-ink-2">{o.d}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <div>
          <p className="mb-1.5 text-[13px] font-medium text-ink-2">
            Undang anggota {members.length > 0 && <span className="tabular">({members.length})</span>}
          </p>
          <UserPicker
            users={users}
            picked={members}
            onToggle={(id) => setMembers((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]))}
          />
        </div>

        {error && (
          <p role="alert" className="text-[13px] text-danger">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" disabled={busy}>
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Buat ruangan
          </Button>
        </div>
      </form>
  );
}
