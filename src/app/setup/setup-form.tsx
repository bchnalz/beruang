"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { signIn } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";

/** First admin: chosen here, then signed in straight away. */
export function SetupForm() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const username = String(fd.get("username") ?? "").trim().toLowerCase();
    const name = String(fd.get("name") ?? "").trim();
    const password = String(fd.get("password") ?? "");
    if (password !== String(fd.get("confirm") ?? "")) return setError("Kedua kata sandi tidak sama.");
    setPending(true);
    setError(null);
    const res = await fetch("/api/setup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username, name, password }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (res.status === 409) return void (window.location.href = "/masuk");
      setPending(false);
      return setError(body?.error ?? "Gagal membuat admin. Coba lagi.");
    }
    const signed = await signIn.username({ username, password });
    window.location.href = signed.error ? "/masuk" : "/admin";
  }

  return (
    <div className="rounded-xl border border-line bg-paper p-6 shadow-[0_1px_2px_rgba(45,36,54,0.04),0_8px_24px_-12px_rgba(45,36,54,0.12)]">
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Nama lengkap" name="name" autoComplete="name" autoFocus required maxLength={100} />
        <Field
          label="Username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          pattern="[a-zA-Z0-9][a-zA-Z0-9._\-]{2,31}"
          hint="3–32 karakter: huruf kecil, angka, titik, strip, garis bawah."
        />
        <Field label="Kata sandi" name="password" type="password" autoComplete="new-password" minLength={10} required />
        <Field label="Ulangi kata sandi" name="confirm" type="password" autoComplete="new-password" minLength={10} required />
        {error && (
          <p role="alert" className="text-[14px] text-danger">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={pending}>
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Buat admin dan masuk
        </Button>
      </form>
      <p className="mt-4 text-[13px] text-ink-3">
        Halaman ini hanya bisa dipakai sekali. Setelah admin pertama dibuat, akun lain dibuat dari halaman Admin.
      </p>
    </div>
  );
}
