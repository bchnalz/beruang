import { NextResponse, type NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { driveUploads } from "@/db/schema";
import { badRequest, HttpError, notFound, route } from "@/server/http";
import { requireUser } from "@/server/session";
import { DRIVE_CHUNK_BYTES, putDriveChunk } from "@/server/drive";

/**
 * One chunk of a Drive upload: PUT the raw bytes with ?offset=. Chunks go in
 * order and are 4 MiB except the last, so each request stays under Vercel's
 * function body limit. The Drive session URL stays on the server.
 */
export const PUT = route(async (req: NextRequest, ctx: RouteContext<"/api/uploads/[uploadId]">) => {
  const me = await requireUser();
  const { uploadId } = await ctx.params;
  const [up] = await db
    .select()
    .from(driveUploads)
    .where(and(eq(driveUploads.id, uploadId), eq(driveUploads.userId, me.id)));
  if (!up) throw notFound("Upload tidak ditemukan.");
  if (up.driveFileId) return NextResponse.json({ received: up.sizeBytes, done: true });

  const offset = Number(req.nextUrl.searchParams.get("offset"));
  if (offset !== up.received) {
    throw new HttpError(409, "Urutan potongan file tidak cocok.", "offset");
  }
  const chunk = await req.arrayBuffer();
  const remaining = up.sizeBytes - offset;
  const expected = Math.min(DRIVE_CHUNK_BYTES, remaining);
  if (chunk.byteLength !== expected) throw badRequest("Ukuran potongan file tidak valid.");

  const file = await putDriveChunk(up.sessionUrl, chunk, offset, up.sizeBytes);
  const received = offset + chunk.byteLength;
  if (file && received !== up.sizeBytes) throw new HttpError(502, "Google Drive mengakhiri upload terlalu awal.");
  if (!file && received === up.sizeBytes) throw new HttpError(502, "Google Drive belum mengonfirmasi file.");
  await db
    .update(driveUploads)
    .set({ received, driveFileId: file?.id ?? null })
    .where(eq(driveUploads.id, up.id));
  return NextResponse.json({ received, done: Boolean(file) });
});
