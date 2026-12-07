"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

/** Last-resort screen when the app crashes; the error goes to Sentry when configured. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <html lang="id">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#f7f0ea", color: "#2d2436" }}>
        <main style={{ maxWidth: 420, margin: "20vh auto", padding: 24 }}>
          <h1 style={{ fontSize: 20 }}>Ada yang salah</h1>
          <p style={{ color: "#5d5269" }}>
            Aplikasi mengalami error. Tim sudah diberi tahu. Coba muat ulang; pesan dan file Anda aman.
          </p>
          <button
            onClick={reset}
            style={{ marginTop: 12, padding: "8px 16px", borderRadius: 8, border: 0, background: "#7a6a8a", color: "#fff" }}
          >
            Coba lagi
          </button>
        </main>
      </body>
    </html>
  );
}
