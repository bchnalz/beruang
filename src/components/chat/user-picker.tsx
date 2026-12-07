"use client";

import { useEffect, useMemo, useState } from "react";
import { Check } from "lucide-react";
import { api } from "@/lib/api";
import type { UserLite } from "@/lib/types";
import { Avatar } from "@/components/ui/avatar";
import { useChat } from "./context";

export function useDirectory(open: boolean) {
  const [users, setUsers] = useState<UserLite[] | null>(null);
  useEffect(() => {
    if (!open) return;
    api<{ users: UserLite[] }>("/api/users")
      .then((r) => setUsers(r.users))
      .catch(() => setUsers([]));
  }, [open]);
  return users;
}

export function UserPicker({
  users,
  picked,
  onToggle,
  exclude = [],
  single,
}: {
  users: UserLite[] | null;
  picked: string[];
  onToggle: (id: string) => void;
  exclude?: string[];
  single?: boolean;
}) {
  const [q, setQ] = useState("");
  const { presenceOf, statusOf } = useChat();
  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (users ?? []).filter(
      (u) => !exclude.includes(u.id) && (u.name.toLowerCase().includes(term) || (u.username ?? "").includes(term)),
    );
  }, [users, q, exclude]);

  return (
    <div>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Cari nama atau username"
        aria-label="Cari orang"
        onKeyDown={(e) => {
          if (e.key === "Enter" && list[0]) {
            e.preventDefault();
            onToggle(list[0].id);
          }
        }}
        className="h-9 w-full rounded-lg border border-line-strong bg-paper px-3 text-[14px] text-ink placeholder:text-ink-3 focus:border-amethyst focus:outline-none"
      />
      <ul className="mt-2 max-h-[260px] overflow-y-auto">
        {users === null &&
          [0, 1, 2].map((i) => <li key={i} className="my-1 h-10 animate-pulse rounded-lg bg-wash" />)}
        {list.map((u) => {
          const on = picked.includes(u.id);
          return (
            <li key={u.id}>
              <button
                type="button"
                onClick={() => onToggle(u.id)}
                aria-pressed={on}
                className={`flex h-11 w-full items-center gap-2.5 rounded-lg px-2 text-left transition-colors ${
                  on ? "bg-lavender/45" : "hover:bg-wash"
                }`}
              >
                <Avatar id={u.id} name={u.name} size={26} presence={presenceOf(u.id)} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-medium text-ink">{u.name}</span>
                  <span className="block truncate text-[12px] text-ink-2">
                    {[u.username && `@${u.username}`, statusOf(u)].filter(Boolean).join(" · ")}
                  </span>
                </span>
                {!single && on && <Check className="size-4 text-amethyst-strong" />}
              </button>
            </li>
          );
        })}
        {users !== null && list.length === 0 && (
          <li className="px-2 py-3 text-[13px] text-ink-2">
            Tidak ada orang yang cocok. Orang perlu membuat akun dulu sebelum bisa diundang.
          </li>
        )}
      </ul>
    </div>
  );
}
