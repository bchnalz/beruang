import { connection, NextResponse } from "next/server";
import { z } from "zod";
import * as Sentry from "@sentry/nextjs";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

export const unauthorized = () =>
  new HttpError(401, "Sesi Anda berakhir. Silakan masuk lagi.");
export const forbidden = (msg = "Anda tidak punya akses ke ruangan ini.") =>
  new HttpError(403, msg);
export const notFound = (msg = "Tidak ditemukan.") => new HttpError(404, msg);
export const badRequest = (msg: string) => new HttpError(400, msg);
export const tooMany = () =>
  new HttpError(429, "Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.");

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF backstop on top of SameSite=Lax cookies: a browser always sends Origin
 * on a POST/PUT/PATCH/DELETE, so one from another site is refused. Requests
 * without Origin (server-to-server webhooks, cron) are not from a browser
 * page and carry no session cookie to abuse.
 */
function crossSite(req: Request) {
  if (SAFE_METHODS.has(req.method)) return false;
  if (req.headers.get("sec-fetch-site") === "cross-site") return true;
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host !== new URL(req.url).host;
  } catch {
    return true;
  }
}

/** Wrap a route handler so thrown HttpErrors and zod errors become JSON. */
export function route<Args extends unknown[]>(
  handler: (...args: Args) => Promise<Response>,
) {
  return async (...args: Args): Promise<Response> => {
    // Every API route is per-request (session-bound): never prerender.
    // Outside the try so Next.js can handle its own prerender signal.
    await connection();
    try {
      const req = args[0];
      if (req instanceof Request && crossSite(req)) {
        throw new HttpError(403, "Permintaan dari situs lain ditolak.");
      }
      return await handler(...args);
    } catch (err) {
      if (err instanceof HttpError) {
        return NextResponse.json(
          { error: err.message, ...(err.code ? { code: err.code } : {}) },
          { status: err.status },
        );
      }
      if (err instanceof z.ZodError) {
        return NextResponse.json(
          { error: err.issues[0]?.message ?? "Data tidak valid." },
          { status: 400 },
        );
      }
      console.error(err);
      Sentry.captureException(err);
      return NextResponse.json(
        { error: "Terjadi kesalahan di server. Coba lagi sebentar." },
        { status: 500 },
      );
    }
  };
}

export async function readJson<T extends z.ZodType>(
  req: Request,
  schema: T,
): Promise<z.infer<T>> {
  let data: unknown;
  try {
    data = await req.json();
  } catch {
    throw badRequest("Body permintaan harus JSON.");
  }
  return schema.parse(data);
}
