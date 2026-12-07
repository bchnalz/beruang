import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { APP_NAME } from "@/config/app";
import { needsSetup } from "@/server/setup";
import { SetupForm } from "./setup-form";

export const metadata: Metadata = { title: "Setup awal" };

/** Open only while the database has no accounts; afterwards it sends people to /masuk. */
async function Gate() {
  await connection();
  if (!(await needsSetup())) redirect("/masuk");
  return <SetupForm />;
}

export default function SetupPage() {
  return (
    <main className="grid min-h-full place-items-center bg-[#d1bce4] px-6 py-16">
      <div className="w-full max-w-[420px]">
        <div className="mb-8 flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/beruang-720.webp" alt="" width={56} height={56} className="rounded-2xl" />
          <div>
            <p className="text-[24px] font-semibold leading-tight tracking-[-0.02em] text-night">Selamat datang di {APP_NAME}</p>
            <p className="text-[15px] text-night/80">Database siap. Buat akun admin pertama.</p>
          </div>
        </div>
        <Suspense fallback={<div className="h-[420px] animate-pulse rounded-xl bg-wash" />}>
          <Gate />
        </Suspense>
      </div>
    </main>
  );
}
