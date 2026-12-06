"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Loader2 } from "lucide-react";
import { signIn, signUp } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";

type Mode = "masuk" | "daftar";

export function AuthForm() {
  const [mode, setMode] = useState<Mode>("masuk");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get("email") ?? "").trim();
    const password = String(fd.get("password") ?? "");
    const name = String(fd.get("name") ?? "").trim();
    setPending(true);
    setError(null);
    const res =
      mode === "masuk"
        ? await signIn.email({ email, password })
        : await signUp.email({ email, password, name });
    if (res.error) {
      setPending(false);
      setError(
        res.error.status === 401
          ? "Email atau kata sandi salah."
          : (res.error.message ?? "Gagal. Coba lagi."),
      );
      setShakeKey((k) => k + 1);
      return;
    }
    window.location.href = "/";
  }

  return (
    <div className="rounded-xl border border-line bg-paper p-6 shadow-[0_1px_2px_rgba(45,36,54,0.04),0_8px_24px_-12px_rgba(45,36,54,0.12)]">
      <div role="tablist" className="mb-6 grid grid-cols-2 rounded-lg bg-wash p-1 text-[14px]">
        {(["masuk", "daftar"] as const).map((m) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            onClick={() => {
              setMode(m);
              setError(null);
            }}
            className="relative rounded-md py-1.5 font-medium text-ink-2 transition-colors aria-selected:text-ink"
          >
            {mode === m && (
              <motion.span
                layoutId="auth-tab"
                className="absolute inset-0 rounded-md bg-paper shadow-[0_1px_2px_rgba(45,36,54,0.08)]"
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              />
            )}
            <span className="relative">{m === "masuk" ? "Masuk" : "Buat akun"}</span>
          </button>
        ))}
      </div>

      <form key={shakeKey} onSubmit={onSubmit} className={`space-y-4 ${shakeKey ? "shake" : ""}`}>
        <AnimatePresence initial={false}>
          {mode === "daftar" && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden"
            >
              <Field label="Nama" name="name" autoComplete="name" required />
            </motion.div>
          )}
        </AnimatePresence>
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <Field
          label="Kata sandi"
          name="password"
          type="password"
          minLength={8}
          autoComplete={mode === "masuk" ? "current-password" : "new-password"}
          hint={mode === "daftar" ? "Minimal 8 karakter." : undefined}
          required
        />
        {error && (
          <p role="alert" className="text-[14px] text-danger">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={pending}>
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {mode === "masuk" ? "Masuk" : "Buat akun"}
        </Button>
      </form>
    </div>
  );
}
