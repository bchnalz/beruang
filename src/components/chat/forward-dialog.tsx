"use client";

import { useMemo, useRef, useState } from "react";
import { Check, Hash, Lock, Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { formatBytes } from "@/lib/format";
import type { FileDTO } from "@/lib/types";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { useToast } from "@/components/ui/toasts";
import { useChat } from "./context";
import { FileGlyph } from "./file-card";

type ForwardState = { file: FileDTO; fromRoomId: string; origin: DOMRect | null };

export function ForwardDialog({ state, onClose }: { state: ForwardState | null; onClose: () => void }) {
  return (
    <Dialog open={!!state} onClose={onClose} title="Teruskan file" width={480}>
      {state && <ForwardBody state={state} onClose={onClose} />}
    </Dialog>
  );
}

function ForwardBody({ state, onClose }: { state: ForwardState; onClose: () => void }) {
  const { rooms, launchFlights } = useChat();
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);

  const options = useMemo(
    () =>
      rooms.filter(
        (r) => r.id !== state.fromRoomId && r.name.toLowerCase().includes(query.trim().toLowerCase()),
      ),
    [rooms, state.fromRoomId, query],
  );

  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  async function submit() {
    if (picked.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/api/files/${state.file.id}/forward`, {
        method: "POST",
        json: { fromRoomId: state.fromRoomId, targetRoomIds: picked, note },
      });
      const origin = panel.current?.getBoundingClientRect() ?? state.origin;
      if (origin) launchFlights(picked.map((toRoomId) => ({ name: state.file.name, from: origin, toRoomId })));
      const names = rooms.filter((r) => picked.includes(r.id)).map((r) => r.name);
      toast("ok", names.length === 1 ? `Diteruskan ke ${names[0]}` : `Diteruskan ke ${names.length} ruangan`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal meneruskan file.");
    } finally {
      setBusy(false);
    }
  }

  return (
        <div ref={panel}>
          <div className="flex items-center gap-3 border-b border-line bg-cream/50 px-5 py-3">
            <FileGlyph file={state.file} size={32} />
            <div className="min-w-0">
              <p className="truncate text-[14px] font-medium text-ink">{state.file.name}</p>
              <p className="tabular text-[12px] text-ink-2">{formatBytes(state.file.sizeBytes)} · tanpa upload ulang</p>
            </div>
          </div>

          <div className="px-5 pt-4">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari ruangan tujuan"
              aria-label="Cari ruangan tujuan"
              onKeyDown={(e) => {
                if (e.key === "Enter" && options[0]) {
                  e.preventDefault();
                  if (e.metaKey || e.ctrlKey) void submit();
                  else toggle(options[0].id);
                }
              }}
              className="h-9 w-full rounded-lg border border-line-strong bg-paper px-3 text-[14px] text-ink placeholder:text-ink-3 focus:border-amethyst focus:outline-none"
            />
          </div>

          <ul className="mt-2 max-h-[280px] overflow-y-auto px-3" role="listbox" aria-multiselectable>
            {options.map((r) => {
              const on = picked.includes(r.id);
              const Icon = r.isPrivate ? Lock : Hash;
              return (
                <li key={r.id}>
                  <button
                    role="option"
                    aria-selected={on}
                    onClick={() => toggle(r.id)}
                    className={`flex h-10 w-full items-center gap-2.5 rounded-lg px-2 text-left text-[14px] transition-colors ${
                      on ? "bg-lavender/45 text-ink" : "text-ink-2 hover:bg-wash hover:text-ink"
                    }`}
                  >
                    <span
                      className={`grid size-[18px] place-items-center rounded-[5px] border transition-colors ${
                        on ? "border-amethyst bg-amethyst text-white" : "border-line-strong bg-paper"
                      }`}
                    >
                      {on && <Check className="size-3" strokeWidth={3} />}
                    </span>
                    {r.isDirect && r.peer ? (
                      <Avatar id={r.peer.id} name={r.peer.name} size={20} />
                    ) : (
                      <Icon className="size-4 text-ink-3" aria-hidden />
                    )}
                    <span className="truncate">{r.name}</span>
                  </button>
                </li>
              );
            })}
            {options.length === 0 && (
              <li className="px-2 py-3 text-[13px] text-ink-2">Tidak ada ruangan lain yang cocok.</li>
            )}
          </ul>

          <div className="px-5 pt-3">
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Catatan (opsional)"
              aria-label="Catatan"
              rows={2}
              className="w-full resize-none rounded-lg border border-line-strong bg-paper px-3 py-2 text-[14px] text-ink placeholder:text-ink-3 focus:border-amethyst focus:outline-none"
            />
          </div>

          {error && (
            <p role="alert" className="px-5 pt-2 text-[13px] text-danger">
              {error}
            </p>
          )}

          <div className="flex items-center justify-between gap-3 px-5 py-4">
            <p className="tabular text-[13px] text-ink-2">
              {picked.length ? `${picked.length} ruangan dipilih` : "Pilih satu atau beberapa ruangan"}
            </p>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={onClose}>
                Batal
              </Button>
              <Button onClick={submit} disabled={!picked.length || busy}>
                {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
                Teruskan
              </Button>
            </div>
          </div>
        </div>
  );
}
