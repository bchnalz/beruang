"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { signIn } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";

/** Username sign-in. Accounts are created by an admin; there is no sign-up. */
export function AuthForm() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const username = String(fd.get("username") ?? "").trim().toLowerCase();
    const password = String(fd.get("password") ?? "");
    setPending(true);
    setError(null);
    const res = await signIn.username({ username, password });
    if (res.error) {
      setPending(false);
      const status = res.error.status;
      setError(
        status === 429
          ? "Terlalu banyak percobaan. Tunggu satu menit lalu coba lagi."
          : status === 403
            ? (res.error.message ?? "Akun ini dinonaktifkan. Hubungi admin.")
            : "Username atau kata sandi salah.",
      );
      setShakeKey((k) => k + 1);
      return;
    }
    window.location.href = "/";
  }

  return (
    <div className="rounded-xl border border-line bg-paper p-6 shadow-[0_1px_2px_rgba(45,36,54,0.04),0_8px_24px_-12px_rgba(45,36,54,0.12)]">
      <form key={shakeKey} onSubmit={onSubmit} className={`space-y-4 ${shakeKey ? "shake" : ""}`}>
        <Field
          label="Username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus
          required
        />
        <Field label="Kata sandi" name="password" type="password" autoComplete="current-password" required />
        {error && (
          <p role="alert" className="text-[14px] text-danger">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={pending}>
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Masuk
        </Button>
      </form>
      <p className="mt-4 text-[13px] text-ink-3">
        Belum punya akun atau lupa kata sandi? Hubungi admin untuk dibuatkan
        atau di-reset.
      </p>
    </div>
  );
}
