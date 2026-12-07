import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/session";
import { APP_NAME } from "@/config/app";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Ganti kata sandi" };

async function Gate() {
  const user = await getCurrentUser();
  if (!user) redirect("/masuk");
  return <PasswordForm forced={user.mustChangePassword} name={user.name} />;
}

export default function ChangePasswordPage() {
  return (
    <main className="grid min-h-full place-items-center bg-[#d1bce4] px-6 py-16">
      <div className="w-full max-w-[400px]">
        <div className="mb-8 flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/beruang-720.webp" alt="" width={56} height={56} className="rounded-2xl" />
          <p className="text-[24px] font-semibold leading-tight tracking-[-0.02em] text-ink">{APP_NAME}</p>
        </div>
        <Suspense fallback={<div className="h-[360px] animate-pulse rounded-xl bg-wash" />}>
          <Gate />
        </Suspense>
      </div>
    </main>
  );
}
