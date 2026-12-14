"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { UpdateBanner } from "@/components/chat/update-banner";
import Link from "next/link";
import {
  ArrowLeft,
  Copy,
  Download,
  FileUp,
  KeyRound,
  Loader2,
  Lock,
  Hash,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
} from "lucide-react";
import { api } from "@/lib/api";
import { formatBytes, formatShortDate } from "@/lib/format";
import { downloadText, parseUserImport, toCsv, type ImportRow } from "@/lib/csv";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Dialog } from "@/components/ui/dialog";
import { Avatar } from "@/components/ui/avatar";
import { ToastProvider, useToast } from "@/components/ui/toasts";
import { StorageTab } from "./storage-tab";
import type { AdminAuditEntry, AdminRoom, AdminUser } from "@/server/admin-queries";

type Tab = "users" | "import" | "rooms" | "storage" | "audit";
const TABS: { id: Tab; label: string }[] = [
  { id: "users", label: "Pengguna" },
  { id: "import", label: "Import pengguna" },
  { id: "rooms", label: "Ruangan" },
  { id: "storage", label: "Penyimpanan" },
  { id: "audit", label: "Log aktivitas" },
];

export function AdminApp(props: { appName: string; meId: string }) {
  return (
    <ToastProvider>
      <AdminShell {...props} />
      <UpdateBanner />
    </ToastProvider>
  );
}

function AdminShell({ appName, meId }: { appName: string; meId: string }) {
  const [tab, setTab] = useState<Tab>("users");
  // Back from Google (?drive=...): land on the storage tab.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (new URLSearchParams(window.location.search).has("drive")) setTab("storage");
  }, []);
  return (
    <div className="min-h-dvh bg-cream">
      <header className="sticky top-0 z-10 max-md:top-[env(safe-area-inset-top)] border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1180px] items-center gap-4 px-6 max-md:gap-2 max-md:px-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[14px] text-ink-2 transition-colors hover:bg-wash hover:text-ink"
          >
            <ArrowLeft className="size-4" aria-hidden /> <span className="max-md:hidden">Kembali ke chat</span><span className="md:hidden">Chat</span>
          </Link>
          <h1 className="flex items-center gap-2 text-[16px] font-semibold text-ink">
            <ShieldCheck className="size-4 text-amethyst" aria-hidden /> Admin {appName}
          </h1>
        </div>
        <nav className="mx-auto flex max-w-[1180px] gap-1 px-6 max-md:overflow-x-auto max-md:px-2" role="tablist" aria-label="Bagian admin">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className="-mb-px shrink-0 whitespace-nowrap border-b-2 border-transparent px-3 py-2.5 text-[14px] font-medium text-ink-2 transition-colors hover:text-ink aria-selected:border-amethyst aria-selected:text-ink"
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-[1180px] px-6 py-6 max-md:px-3 max-md:py-4 max-md:pb-[max(16px,env(safe-area-inset-bottom))]">
        {tab === "users" && <UsersTab meId={meId} />}
        {tab === "import" && <ImportTab onDone={() => setTab("users")} />}
        {tab === "rooms" && <RoomsTab />}
        {tab === "storage" && <StorageTab />}
        {tab === "audit" && <AuditTab />}
      </main>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Users                                                               */
/* ------------------------------------------------------------------ */

function statusOf(u: AdminUser) {
  if (u.deactivatedAt) return { label: "Nonaktif", cls: "bg-wash text-ink-3" };
  if (u.loginLocked) return { label: "Terkunci", cls: "bg-apricot/25 text-apricot-ink" };
  if (u.mustChangePassword) return { label: "Belum ganti sandi", cls: "bg-apricot/25 text-apricot-ink" };
  return { label: "Aktif", cls: "bg-sage/20 text-sage-ink" };
}

function UsersTab({ meId }: { meId: string }) {
  const toast = useToast();
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [credential, setCredential] = useState<{ username: string; name: string; password: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(
    () =>
      api<{ users: AdminUser[] }>("/api/admin/users")
        .then((r) => setUsers(r.users))
        .catch(() => toast("error", "Gagal memuat pengguna.")),
    [toast],
  );
  useEffect(() => {
    void load();
  }, [load]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (users ?? []).filter(
      (u) =>
        !term ||
        u.name.toLowerCase().includes(term) ||
        (u.username ?? "").includes(term) ||
        (u.email ?? "").includes(term),
    );
  }, [users, q]);

  async function act(u: AdminUser, key: string, fn: () => Promise<void>) {
    setBusy(`${u.id}:${key}`);
    try {
      await fn();
      await load();
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "Gagal.");
    } finally {
      setBusy(null);
    }
  }

  const resetPassword = (u: AdminUser) =>
    act(u, "reset", async () => {
      const { password } = await api<{ password: string }>(`/api/admin/users/${u.id}/reset-password`, {
        method: "POST",
      });
      setCredential({ username: u.username ?? "", name: u.name, password });
    });

  const unlock = (u: AdminUser) =>
    act(u, "unlock", async () => {
      await api(`/api/admin/users/${u.id}/unlock`, { method: "POST" });
      toast("ok", `${u.name} bisa masuk lagi`);
    });

  const patch = (u: AdminUser, key: string, body: Record<string, unknown>, ok: string) =>
    act(u, key, async () => {
      await api(`/api/admin/users/${u.id}`, { method: "PATCH", json: body });
      toast("ok", ok);
    });

  const active = users?.filter((u) => !u.deactivatedAt).length ?? 0;
  const pending = users?.filter((u) => !u.deactivatedAt && u.mustChangePassword).length ?? 0;

  return (
    <section>
      <div className="mb-4 flex items-center gap-3 max-md:flex-wrap">
        <div className="relative w-[320px] max-md:w-full">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari nama, username, atau email"
            aria-label="Cari pengguna"
            className="h-9 w-full rounded-lg border border-line-strong bg-paper pl-9 pr-3 text-[14px] text-ink placeholder:text-ink-3 focus:border-amethyst focus:outline-none"
          />
        </div>
        <p className="text-[13px] text-ink-2">
          {users ? `${active} aktif · ${pending} belum ganti sandi · ${users.length - active} nonaktif` : "Memuat…"}
        </p>
        <Button className="ml-auto" onClick={() => setCreating(true)}>
          <UserPlus className="size-4" aria-hidden /> Tambah pengguna
        </Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-paper max-md:overflow-x-auto">
        <table className="w-full text-left text-[14px] max-md:min-w-[720px]">
          <thead className="border-b border-line bg-wash/60 text-[12px] uppercase tracking-wide text-ink-2">
            <tr>
              <th className="px-4 py-2.5 font-medium">Nama</th>
              <th className="px-4 py-2.5 font-medium">Username</th>
              <th className="px-4 py-2.5 font-medium">Peran</th>
              <th className="px-4 py-2.5 font-medium">Status</th>
              <th className="px-4 py-2.5 font-medium">Terakhir aktif</th>
              <th className="px-4 py-2.5 text-right font-medium">Tindakan</th>
            </tr>
          </thead>
          <tbody>
            {users === null &&
              [0, 1, 2].map((i) => (
                <tr key={i}>
                  <td colSpan={6} className="px-4 py-3">
                    <div className="h-6 animate-pulse rounded bg-wash" />
                  </td>
                </tr>
              ))}
            {shown.map((u) => {
              const s = statusOf(u);
              const self = u.id === meId;
              return (
                <tr key={u.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <Avatar id={u.id} name={u.name} size={26} />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink">
                          {u.name} {self && <span className="text-[12px] font-normal text-ink-3">(Anda)</span>}
                        </p>
                        {u.email && <p className="truncate text-[12px] text-ink-3">{u.email}</p>}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[13px] text-ink-2">{u.username ?? "—"}</td>
                  <td className="px-4 py-2.5 text-ink-2">{u.role === "admin" ? "Admin" : "Pengguna"}</td>
                  <td className="px-4 py-2.5">
                    <span className={`rounded-full px-2 py-0.5 text-[12px] font-medium ${s.cls}`}>{s.label}</span>
                  </td>
                  <td className="tabular px-4 py-2.5 text-ink-2">
                    {u.lastActiveAt ? formatShortDate(u.lastActiveAt) : "Belum pernah"}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-1">
                      {u.loginLocked && (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busy === `${u.id}:unlock`}
                          onClick={() => unlock(u)}
                          title="Terlalu banyak percobaan masuk yang gagal. Buka agar bisa masuk lagi."
                        >
                          Buka kunci
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => setEditing(u)}>
                        Ubah
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy === `${u.id}:reset` || Boolean(u.deactivatedAt)}
                        onClick={() => resetPassword(u)}
                        title="Buat kata sandi sementara baru dan keluarkan dari semua perangkat"
                      >
                        <KeyRound className="size-3.5" aria-hidden /> Reset sandi
                      </Button>
                      {!self && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy === `${u.id}:role`}
                          onClick={() =>
                            patch(
                              u,
                              "role",
                              { role: u.role === "admin" ? "user" : "admin" },
                              u.role === "admin" ? `${u.name} bukan admin lagi` : `${u.name} sekarang admin`,
                            )
                          }
                        >
                          {u.role === "admin" ? "Cabut admin" : "Jadikan admin"}
                        </Button>
                      )}
                      {!self && (
                        <ConfirmButton
                          label={u.deactivatedAt ? "Aktifkan" : "Nonaktifkan"}
                          confirmLabel={u.deactivatedAt ? "Aktifkan?" : "Yakin nonaktifkan?"}
                          danger={!u.deactivatedAt}
                          busy={busy === `${u.id}:active`}
                          onConfirm={() =>
                            patch(
                              u,
                              "active",
                              { active: Boolean(u.deactivatedAt) },
                              u.deactivatedAt ? `${u.name} aktif lagi` : `${u.name} dinonaktifkan dan dikeluarkan`,
                            )
                          }
                        />
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {users && shown.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-ink-3">
                  Tidak ada pengguna yang cocok.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[13px] text-ink-3">
        Nonaktifkan langsung mengeluarkan orang itu dari semua perangkat. Pesan dan file yang sudah dikirimnya tetap ada.
      </p>

      <CreateUserDialog
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(c) => {
          setCreating(false);
          setCredential(c);
          void load();
        }}
      />
      <EditUserDialog user={editing} onClose={() => setEditing(null)} onSaved={() => void load()} />
      <CredentialDialog credential={credential} onClose={() => setCredential(null)} />
    </section>
  );
}

function ConfirmButton(props: {
  label: string;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  icon?: React.ReactNode;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <Button
      size="sm"
      variant={armed && props.danger ? "danger" : "ghost"}
      disabled={props.busy}
      onClick={() => {
        if (armed) {
          setArmed(false);
          props.onConfirm();
        } else setArmed(true);
      }}
    >
      {props.busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : props.icon}
      {armed ? props.confirmLabel : props.label}
    </Button>
  );
}

function CreateUserDialog(props: {
  open: boolean;
  onClose: () => void;
  onCreated: (c: { username: string; name: string; password: string }) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [role, setRole] = useState<"user" | "admin">("user");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setPending(true);
    setError(null);
    try {
      const { result } = await api<{ result: { username: string; name: string; password: string } }>(
        "/api/admin/users",
        {
          method: "POST",
          json: {
            username: String(fd.get("username") ?? ""),
            name: String(fd.get("name") ?? ""),
            email: String(fd.get("email") ?? "") || null,
            role,
          },
        },
      );
      setRole("user");
      props.onCreated(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat pengguna.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={props.open} onClose={props.onClose} title="Tambah pengguna" width={460}>
      <form onSubmit={onSubmit} className="space-y-4 px-5 py-4">
        <Field label="Nama lengkap" name="name" required maxLength={80} />
        <Field
          label="Username"
          name="username"
          required
          autoCapitalize="none"
          spellCheck={false}
          pattern="[a-zA-Z0-9][a-zA-Z0-9._\-]{2,31}"
          hint="3–32 karakter: huruf, angka, titik, minus, garis bawah. Dipakai untuk masuk."
        />
        <Field label="Email (opsional)" name="email" type="email" />
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium text-ink-2">Peran</legend>
          <div className="grid grid-cols-2 gap-2">
            {(["user", "admin"] as const).map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={role === r}
                onClick={() => setRole(r)}
                className="rounded-lg border border-line bg-paper p-2.5 text-left text-[14px] transition-colors hover:border-line-strong aria-pressed:border-amethyst aria-pressed:bg-lavender/35"
              >
                <span className="font-medium text-ink">{r === "user" ? "Pengguna" : "Admin"}</span>
                <span className="block text-[12px] text-ink-2">
                  {r === "user" ? "Chat dan berbagi file" : "Plus halaman admin"}
                </span>
              </button>
            ))}
          </div>
        </fieldset>
        {error && (
          <p role="alert" className="text-[13px] text-danger">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={props.onClose}>
            Batal
          </Button>
          <Button type="submit" disabled={pending}>
            {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Buat akun
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function EditUserDialog(props: { user: AdminUser | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const u = props.user;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!u) return;
    const fd = new FormData(e.currentTarget);
    setPending(true);
    setError(null);
    try {
      await api(`/api/admin/users/${u.id}`, {
        method: "PATCH",
        json: { name: String(fd.get("name") ?? ""), email: String(fd.get("email") ?? "") || null },
      });
      toast("ok", "Perubahan disimpan");
      props.onSaved();
      props.onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={Boolean(u)} onClose={props.onClose} title={`Ubah ${u?.username ?? ""}`} width={440}>
      {u && (
        <form key={u.id} onSubmit={onSubmit} className="space-y-4 px-5 py-4">
          <Field label="Nama lengkap" name="name" defaultValue={u.name} required maxLength={80} />
          <Field label="Email (opsional)" name="email" type="email" defaultValue={u.email ?? ""} />
          <p className="text-[13px] text-ink-3">Username tidak bisa diubah karena dipakai untuk masuk.</p>
          {error && (
            <p role="alert" className="text-[13px] text-danger">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={props.onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
              Simpan
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

function CredentialDialog(props: {
  credential: { username: string; name: string; password: string } | null;
  onClose: () => void;
}) {
  const toast = useToast();
  const c = props.credential;
  const text = c ? `Username: ${c.username}\nKata sandi sementara: ${c.password}` : "";
  return (
    <Dialog open={Boolean(c)} onClose={props.onClose} title="Kata sandi sementara" width={440}>
      {c && (
        <div className="space-y-4 px-5 py-4">
          <p className="text-[14px] text-ink-2">
            Berikan ke <span className="font-medium text-ink">{c.name}</span>. Kata sandi ini hanya tampil sekali, dan
            dia wajib menggantinya saat pertama masuk.
          </p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-lg bg-wash px-4 py-3 text-[14px]">
            <dt className="text-ink-2">Username</dt>
            <dd className="font-mono text-ink">{c.username}</dd>
            <dt className="text-ink-2">Kata sandi</dt>
            <dd className="select-all font-mono text-ink">{c.password}</dd>
          </dl>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={async () => {
                await navigator.clipboard.writeText(text);
                toast("ok", "Disalin");
              }}
            >
              <Copy className="size-4" aria-hidden /> Salin
            </Button>
            <Button onClick={props.onClose}>Selesai</Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Import                                                              */
/* ------------------------------------------------------------------ */

type ImportResult = { username: string; name: string; password?: string; error?: string };

const SAMPLE = "username,nama,email,peran\nandi.wijaya,Andi Wijaya,andi@kantor.co.id,user\nsiti,Siti Rahma,,admin";

function ImportTab({ onDone }: { onDone: () => void }) {
  const toast = useToast();
  const [text, setText] = useState("");
  const [results, setResults] = useState<ImportResult[] | null>(null);
  const [pending, setPending] = useState(false);
  const rows: ImportRow[] = useMemo(() => (text.trim() ? parseUserImport(text) : []), [text]);

  async function readFile(file: File) {
    setText(await file.text());
    setResults(null);
  }

  async function run() {
    setPending(true);
    try {
      const { results } = await api<{ results: ImportResult[] }>("/api/admin/users/import", {
        method: "POST",
        json: { users: rows },
      });
      setResults(results);
      const ok = results.filter((r) => r.password).length;
      toast(ok === results.length ? "ok" : "error", `${ok} dari ${results.length} akun dibuat`);
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "Import gagal.");
    } finally {
      setPending(false);
    }
  }

  function downloadResults() {
    if (!results) return;
    downloadText(
      `akun-beruang-${new Date().toISOString().slice(0, 10)}.csv`,
      toCsv([
        ["username", "nama", "kata_sandi_sementara", "keterangan"],
        ...results.map((r) => [r.username, r.name, r.password ?? "", r.error ?? "dibuat"]),
      ]),
    );
  }

  if (results) {
    const created = results.filter((r) => r.password);
    return (
      <section className="space-y-4">
        <div className="rounded-xl border border-apricot/60 bg-apricot/15 px-4 py-3 text-[14px] text-apricot-ink">
          Unduh atau salin kata sandi sekarang. Setelah halaman ini ditutup, kata sandi sementara tidak bisa dilihat lagi
          (hanya bisa di-reset).
        </div>
        <div className="flex items-center gap-2">
          <p className="text-[14px] text-ink-2">
            {created.length} akun dibuat, {results.length - created.length} gagal.
          </p>
          <Button className="ml-auto" variant="secondary" onClick={downloadResults}>
            <Download className="size-4" aria-hidden /> Unduh CSV kata sandi
          </Button>
          <Button
            onClick={() => {
              setResults(null);
              setText("");
              onDone();
            }}
          >
            Selesai
          </Button>
        </div>
        <ResultTable results={results} />
      </section>
    );
  }

  return (
    <section className="grid grid-cols-[1fr_1fr] gap-6">
      <div className="space-y-3">
        <h2 className="text-[16px] font-semibold text-ink">Tempel atau pilih file CSV</h2>
        <p className="text-[14px] text-ink-2">
          Kolom: <code className="rounded bg-wash px-1">username</code>, <code className="rounded bg-wash px-1">nama</code>,{" "}
          <code className="rounded bg-wash px-1">email</code> (opsional), <code className="rounded bg-wash px-1">peran</code>{" "}
          (opsional: admin/user). Pemisah koma atau titik koma. Setiap akun mendapat kata sandi sementara dan wajib
          menggantinya saat pertama masuk.
        </p>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={SAMPLE}
          aria-label="Data CSV pengguna"
          spellCheck={false}
          className="h-[300px] w-full resize-y rounded-lg border border-line-strong bg-paper p-3 font-mono text-[13px] text-ink placeholder:text-ink-3 focus:border-amethyst focus:outline-none"
        />
        <div className="flex gap-2">
          <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-line-strong bg-paper px-4 text-[14px] font-medium text-ink hover:bg-wash">
            <FileUp className="size-4" aria-hidden /> Pilih file .csv
            <input
              type="file"
              accept=".csv,text/csv,text/plain"
              className="sr-only"
              onChange={(e) => e.target.files?.[0] && readFile(e.target.files[0])}
            />
          </label>
          <Button variant="ghost" onClick={() => downloadText("contoh-import-beruang.csv", SAMPLE.replace(/\n/g, "\r\n"))}>
            <Download className="size-4" aria-hidden /> Contoh CSV
          </Button>
        </div>
      </div>
      <div className="space-y-3">
        <div className="flex items-center">
          <h2 className="text-[16px] font-semibold text-ink">Pratinjau ({rows.length})</h2>
          <Button className="ml-auto" disabled={!rows.length || pending} onClick={run}>
            {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Buat {rows.length || ""} akun
          </Button>
        </div>
        <div className="max-h-[420px] overflow-y-auto rounded-xl border border-line bg-paper">
          <table className="w-full text-left text-[13px]">
            <thead className="sticky top-0 bg-wash text-[12px] text-ink-2">
              <tr>
                <th className="px-3 py-2 font-medium">Username</th>
                <th className="px-3 py-2 font-medium">Nama</th>
                <th className="px-3 py-2 font-medium">Email</th>
                <th className="px-3 py-2 font-medium">Peran</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-t border-line">
                  <td className="px-3 py-1.5 font-mono">{r.username || <em className="text-danger">kosong</em>}</td>
                  <td className="px-3 py-1.5">{r.name || <em className="text-danger">kosong</em>}</td>
                  <td className="px-3 py-1.5 text-ink-2">{r.email ?? "—"}</td>
                  <td className="px-3 py-1.5 text-ink-2">{r.role}</td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={4} className="px-3 py-8 text-center text-ink-3">
                    Belum ada data.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

function ResultTable({ results }: { results: ImportResult[] }) {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-paper max-md:overflow-x-auto">
      <table className="w-full text-left text-[14px] max-md:min-w-[720px]">
        <thead className="bg-wash text-[12px] text-ink-2">
          <tr>
            <th className="px-4 py-2 font-medium">Username</th>
            <th className="px-4 py-2 font-medium">Nama</th>
            <th className="px-4 py-2 font-medium">Kata sandi sementara</th>
          </tr>
        </thead>
        <tbody>
          {results.map((r, i) => (
            <tr key={i} className="border-t border-line">
              <td className="px-4 py-2 font-mono text-[13px]">{r.username}</td>
              <td className="px-4 py-2">{r.name}</td>
              <td className="px-4 py-2">
                {r.password ? (
                  <span className="select-all font-mono text-[13px]">{r.password}</span>
                ) : (
                  <span className="text-[13px] text-danger">{r.error}</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Rooms                                                               */
/* ------------------------------------------------------------------ */

function RoomsTab() {
  const toast = useToast();
  const [data, setData] = useState<{ rooms: AdminRoom[]; storage: { files: number; bytes: number } } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(
    () =>
      api<{ rooms: AdminRoom[]; storage: { files: number; bytes: number } }>("/api/admin/rooms")
        .then(setData)
        .catch(() => toast("error", "Gagal memuat ruangan.")),
    [toast],
  );
  useEffect(() => {
    void load();
  }, [load]);

  async function remove(r: AdminRoom) {
    setBusy(r.id);
    try {
      await api(`/api/rooms/${r.id}`, { method: "DELETE" });
      toast("ok", `Ruangan ${r.name} dihapus`);
      await load();
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "Gagal menghapus ruangan.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section>
      <p className="mb-4 text-[14px] text-ink-2">
        {data
          ? `${data.rooms.length} ruangan · ${data.storage.files} file tersimpan · ${formatBytes(data.storage.bytes)} terpakai`
          : "Memuat…"}
      </p>
      <div className="overflow-hidden rounded-xl border border-line bg-paper max-md:overflow-x-auto">
        <table className="w-full text-left text-[14px] max-md:min-w-[720px]">
          <thead className="border-b border-line bg-wash/60 text-[12px] uppercase tracking-wide text-ink-2">
            <tr>
              <th className="px-4 py-2.5 font-medium">Ruangan</th>
              <th className="px-4 py-2.5 font-medium">Dibuat oleh</th>
              <th className="px-4 py-2.5 text-right font-medium">Anggota</th>
              <th className="px-4 py-2.5 text-right font-medium">Pesan</th>
              <th className="px-4 py-2.5 text-right font-medium">File</th>
              <th className="px-4 py-2.5 font-medium">Terakhir aktif</th>
              <th className="px-4 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {data?.rooms.map((r) => (
              <tr key={r.id} className="border-b border-line last:border-0">
                <td className="px-4 py-2.5">
                  <span className="flex items-center gap-1.5 font-medium text-ink">
                    {r.isPrivate ? (
                      <Lock className="size-3.5 text-ink-3" aria-label="Privat" />
                    ) : (
                      <Hash className="size-3.5 text-ink-3" aria-label="Publik" />
                    )}
                    {r.name}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-ink-2">{r.createdBy}</td>
                <td className="tabular px-4 py-2.5 text-right text-ink-2">{r.memberCount}</td>
                <td className="tabular px-4 py-2.5 text-right text-ink-2">{r.messageCount}</td>
                <td className="tabular px-4 py-2.5 text-right text-ink-2">{formatBytes(r.fileBytes)}</td>
                <td className="tabular px-4 py-2.5 text-ink-2">{formatShortDate(r.lastMessageAt)}</td>
                <td className="px-4 py-2.5 text-right">
                  <ConfirmButton
                    label="Hapus"
                    confirmLabel="Hapus permanen?"
                    danger
                    icon={<Trash2 className="size-3.5" aria-hidden />}
                    busy={busy === r.id}
                    onConfirm={() => remove(r)}
                  />
                </td>
              </tr>
            ))}
            {data && !data.rooms.length && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-ink-3">
                  Belum ada ruangan.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[13px] text-ink-3">
        Menghapus ruangan menghapus semua pesannya. File yang hanya ada di ruangan itu ikut dihapus dari penyimpanan.
      </p>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Audit                                                               */
/* ------------------------------------------------------------------ */

const ACTION_LABEL: Record<string, string> = {
  "user.create": "membuat akun",
  "user.import": "mengimpor akun",
  "user.reset_password": "me-reset kata sandi",
  "user.unlock": "membuka kunci login",
  "user.deactivate": "menonaktifkan",
  "user.activate": "mengaktifkan",
  "user.role": "mengubah peran",
  "user.update": "mengubah data",
  "user.password_changed": "mengganti kata sandinya",
  "room.delete": "menghapus ruangan",
  "room.member_remove": "mengeluarkan",
  "room.member_role": "mengubah peran anggota ruangan",
  "room.leave": "keluar dari ruangan",
  "file.download": "mengunduh",
  "storage.drive.connect": "menghubungkan Google Drive",
  "storage.drive.disconnect": "memutus Google Drive",
  "file.forward": "meneruskan",
  "file.delete": "menghapus file",
  "message.delete": "menghapus pesan",
  "message.edit": "mengedit pesan",
};

function describe(e: AdminAuditEntry) {
  const meta = e.meta ?? {};
  if (e.action === "user.import") return `${meta.created ?? 0} dibuat, ${meta.failed ?? 0} gagal`;
  if (e.action === "user.create") return String(meta.username ?? "");
  if (e.action === "user.role") return `${e.targetLabel ?? ""} → ${meta.role === "admin" ? "admin" : "pengguna"}`;
  if (e.action === "file.forward") {
    const n = Array.isArray(meta.to) ? meta.to.length : 0;
    return `${e.targetLabel ?? "file"} ke ${n} ruangan`;
  }
  return e.targetLabel ?? "";
}

function AuditTab() {
  const toast = useToast();
  const [entries, setEntries] = useState<AdminAuditEntry[] | null>(null);
  const [filter, setFilter] = useState<"all" | "files" | "accounts">("all");
  useEffect(() => {
    api<{ entries: AdminAuditEntry[] }>("/api/admin/audit")
      .then((r) => setEntries(r.entries))
      .catch(() => toast("error", "Gagal memuat log."));
  }, [toast]);
  const shown = (entries ?? []).filter((e) =>
    filter === "all" ? true : filter === "files" ? /^(file|message)\./.test(e.action) : /^(user|room)\./.test(e.action),
  );
  return (
    <section>
      <div className="mb-4 flex gap-1.5">
        {(
          [
            ["all", "Semua"],
            ["files", "File dan pesan"],
            ["accounts", "Akun dan ruangan"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            aria-pressed={filter === k}
            onClick={() => setFilter(k)}
            className="h-8 rounded-full border border-line bg-paper px-3 text-[13px] font-medium text-ink-2 hover:border-line-strong aria-pressed:border-amethyst aria-pressed:bg-lavender/50 aria-pressed:text-ink"
          >
            {label}
          </button>
        ))}
        <p className="ml-auto self-center text-[13px] text-ink-3">200 aktivitas terakhir</p>
      </div>
      <ol className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-paper">
        {entries === null && <li className="h-24 animate-pulse bg-wash" />}
        {shown.map((e) => (
          <li key={e.id} className="flex items-baseline gap-3 px-4 py-2.5 text-[14px]">
            <span className="tabular w-[120px] shrink-0 text-[13px] text-ink-3">
              {new Date(e.createdAt).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
            </span>
            <span className="min-w-0 text-ink">
              <span className="font-medium">{e.actorName ?? "Sistem"}</span> {ACTION_LABEL[e.action] ?? e.action}{" "}
              <span className="text-ink-2">{describe(e)}</span>
              {e.roomName && <span className="text-ink-3"> · {e.roomName}</span>}
            </span>
          </li>
        ))}
        {entries && !shown.length && <li className="px-4 py-8 text-center text-ink-3">Belum ada aktivitas.</li>}
      </ol>
    </section>
  );
}
