"use client";

import { api } from "@/lib/api";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toasts";
import { UserPicker, useDirectory } from "./user-picker";

export function DirectDialog({
  open,
  onClose,
  onOpened,
}: {
  open: boolean;
  onClose: () => void;
  onOpened: (roomId: string) => void;
}) {
  const users = useDirectory(open);
  const toast = useToast();
  return (
    <Dialog open={open} onClose={onClose} title="Pesan langsung" width={440}>
      <div className="px-5 py-4">
        <UserPicker
          single
          users={users}
          picked={[]}
          onToggle={async (id) => {
            try {
              const { roomId } = await api<{ roomId: string }>("/api/direct", { method: "POST", json: { userId: id } });
              onClose();
              onOpened(roomId);
            } catch (err) {
              toast("error", err instanceof Error ? err.message : "Gagal membuka percakapan.");
            }
          }}
        />
      </div>
    </Dialog>
  );
}
