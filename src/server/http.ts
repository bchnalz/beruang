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

/** Wrap a route handler so thrown HttpErrors and zod errors become JSON. */
export function route<Args extends unknown[]>(
  handler: (...args: Args) => Promise<Response>,
) {
  return async (...args: Args): Promise<Response> => {
    // Every API route is per-request (session-bound): never prerender.
    // Outside the try so Next.js can handle its own prerender signal.
    await connection();
    try {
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
