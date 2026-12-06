import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/session";
import { APP_NAME } from "@/config/app";
import { AuthForm } from "./auth-form";

export const metadata: Metadata = { title: "Masuk" };

async function RedirectIfSignedIn() {
  if (await getCurrentUser()) redirect("/");
  return null;
}

export default function LoginPage() {
  return (
    <main className="grid min-h-full place-items-center px-6 py-16">
      <div className="w-full max-w-[400px]">
        <div className="mb-8 flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/beruang-720.webp" alt="" width={72} height={72} className="rounded-2xl" />
          <div>
          <p className="text-[28px] font-semibold leading-tight tracking-[-0.02em] text-ink">
            {APP_NAME}
          </p>
          <p className="mt-1 text-[15px] text-ink-2">Berkas antar ruangan, tanpa upload ulang.</p>
          </div>
        </div>
        <Suspense>
          <RedirectIfSignedIn />
        </Suspense>
        <AuthForm />
      </div>
    </main>
  );
}
