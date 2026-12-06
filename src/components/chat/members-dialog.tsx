"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import type { RoomSummary, UserLite } from "@/lib/types";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { useToast } from "@/components/ui/toasts";
import { UserPicker, useDirectory } from "./user-picker";

type Member = UserLite & { role: "owner" | "admin" | "member" };
const roleLabel = { owner: "Pemilik", admin: "Admin", member: "Anggota" };

export function MembersDialog({ room, open, onClose }: { room: RoomSummary; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title={`Anggota ${room.name}`} width={460}>
      <MembersBody room={room} />
    </Dialog>
  );
}

function MembersBody({ room }: { room: RoomSummary }) {
  const toast = useToast();
  const canManage = room.role !== "member";
  const [members, setMembers] = useState<Member[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const users = useDirectory(adding);

  const load = useCallback(
    () =>
      api<{ members: Member[] }>(`/api/rooms/${room.id}/members`)
        .then((r) => setMembers(r.members))
        .catch(() => setMembers([])),
    [room.id],
  );

  useEffect(() => {
    void load();
  }, [load]);

  async function add() {
    setBusy(true);
    try {
      await api(`/api/rooms/${room.id}/members`, { method: "POST", json: { userIds: picked } });
      toast("ok", `${picked.length} anggota ditambahkan`);
      setAdding(false);
      setPicked([]);
      load();
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "Gagal menambahkan anggota.");
    } finally {
      setBusy(false);
    }
  }

  return (
      <div className="px-5 py-4">
        {adding ? (
          <>
            <UserPicker
              users={users}
              picked={picked}
              exclude={(members ?? []).map((m) => m.id)}
              onToggle={(id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))}
            />
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setAdding(false)}>
                Kembali
              </Button>
              <Button onClick={add} disabled={!picked.length || busy}>
                {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
                Tambahkan {picked.length > 0 && picked.length}
              </Button>
            </div>
          </>
        ) : (
          <>
            <ul className="max-h-[340px] overflow-y-auto">
              {members === null &&
                [0, 1, 2].map((i) => <li key={i} className="my-1 h-10 animate-pulse rounded-lg bg-wash" />)}
              {members?.map((m) => (
                <li key={m.id} className="flex h-11 items-center gap-2.5 px-1">
                  <Avatar id={m.id} name={m.name} size={26} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium text-ink">{m.name}</span>
                    <span className="block truncate text-[12px] text-ink-2">{m.email}</span>
                  </span>
                  <span className="text-[12px] text-ink-2">{roleLabel[m.role]}</span>
                </li>
              ))}
            </ul>
            {canManage && (
              <div className="mt-4 flex justify-end">
                <Button onClick={() => setAdding(true)}>Tambah anggota</Button>
              </div>
            )}
          </>
        )}
      </div>
  );
}
