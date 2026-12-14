"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { signOut } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";

export function PasswordForm({ forced, name }: { forced: boolean; name: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const currentPassword = String(fd.get("current") ?? "");
    const newPassword = String(fd.get("next") ?? "");
    const confirm = String(fd.get("confirm") ?? "");
    if (newPassword !== confirm) {
      setError("Konfirmasi kata sandi tidak sama.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await api("/api/me/password", { method: "POST", json: { currentPassword, newPassword } });
      window.location.href = "/";
    } catch (err) {
      setPending(false);
      setError(err instanceof Error ? err.message : "Gagal mengganti kata sandi.");
    }
  }

  return (
    <div className="rounded-xl border border-line bg-paper p-6 shadow-[0_1px_2px_rgba(45,36,54,0.04),0_8px_24px_-12px_rgba(45,36,54,0.12)]">
      <h1 className="text-[18px] font-semibold text-ink">
        {forced ? `Halo ${name.split(" ")[0]}, buat kata sandi Anda` : "Ganti kata sandi"}
      </h1>
      {forced && (
        <p className="mt-1.5 text-[14px] text-ink-2">
          Kata sandi dari admin hanya sementara. Ganti dulu sebelum mulai memakai aplikasi.
        </p>
      )}
      <form onSubmit={onSubmit} className="mt-5 space-y-4">
        <Field
          label={forced ? "Kata sandi sementara" : "Kata sandi saat ini"}
          name="current"
          type="password"
          autoComplete="current-password"
          required
        />
        <Field
          label="Kata sandi baru"
          name="next"
          type="password"
          autoComplete="new-password"
          minLength={10}
          hint="Minimal 10 karakter, tidak memuat username, dan bukan sandi umum seperti bismillah123."
          required
        />
        <Field label="Ulangi kata sandi baru" name="confirm" type="password" autoComplete="new-password" required />
        {error && (
          <p role="alert" className="text-[14px] text-danger">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          {forced ? (
            <Button
              type="button"
              variant="ghost"
              onClick={async () => {
                await signOut();
                window.location.href = "/masuk";
              }}
            >
              Keluar
            </Button>
          ) : (
            <Button type="button" variant="ghost" onClick={() => (window.location.href = "/")}>
              Batal
            </Button>
          )}
          <Button type="submit" className="flex-1" disabled={pending}>
            {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Simpan kata sandi
          </Button>
        </div>
      </form>
    </div>
  );
}
