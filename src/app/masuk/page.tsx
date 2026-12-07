import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/session";
import { needsSetup } from "@/server/setup";
import { APP_NAME } from "@/config/app";
import { AuthForm } from "./auth-form";

export const metadata: Metadata = { title: "Masuk" };

async function RedirectIfSignedIn() {
  if (await getCurrentUser()) redirect("/");
  // Fresh database: the first admin is created at /setup.
  if (await needsSetup()) redirect("/setup");
  return null;
}

export default function LoginPage() {
  return (
    <main className="grid min-h-full grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] max-md:grid-cols-1 max-md:grid-rows-[auto_1fr]">
      {/* Brand half: the illustration's own lavender, as on the splash. */}
      <section className="flex flex-col items-center justify-center bg-[#d1bce4] px-10 py-16 max-md:rounded-b-[28px] max-md:px-6 max-md:pb-7 max-md:pt-[max(28px,env(safe-area-inset-top))]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/beruang-720.webp"
          alt=""
          width={340}
          height={340}
          className="w-[min(340px,30vw)] max-md:w-[min(200px,52vw)] [mask-image:radial-gradient(closest-side,#000_82%,transparent)]"
        />
        <p className="mt-4 font-[family-name:var(--font-display)] text-[56px] leading-none max-md:mt-2 max-md:text-[44px] text-night [text-shadow:3px_3px_0_#f2dde4]">
          {APP_NAME.toUpperCase()}
        </p>
        <p className="mt-2 text-[17px] font-semibold text-night max-md:text-[15px]">Kirim &ldquo;Berkas Antar Ruang&rdquo;</p>
      </section>
      <section className="flex items-center justify-center bg-cream px-10 py-16 max-md:items-start max-md:px-5 max-md:pb-[max(24px,env(safe-area-inset-bottom))] max-md:pt-7">
        <div className="w-full max-w-[380px]">
          <h1 className="mb-1 text-[24px] max-md:text-[22px] font-semibold tracking-[-0.01em] text-amethyst-strong">Masuk ke {APP_NAME}</h1>
          <p className="mb-6 text-[15px] text-ink-2">Pakai username dan kata sandi dari admin Anda.</p>
          <Suspense>
            <RedirectIfSignedIn />
          </Suspense>
          <AuthForm />
        </div>
      </section>
    </main>
  );
}
