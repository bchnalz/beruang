import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { driveUploads } from "@/db/schema";
import { MAX_UPLOAD_BYTES } from "@/config/app";
import { formatBytes } from "@/lib/format";
import { badRequest, readJson, route } from "@/server/http";
import { requireUser } from "@/server/session";
import { requireMember } from "@/server/access";
import { limits } from "@/server/rate-limit";
import { DRIVE_CHUNK_BYTES, getDriveSettings, startDriveUpload } from "@/server/drive";

const Start = z.object({
  roomId: z.string().min(1).max(64),
  name: z.string().trim().min(1).max(255),
  size: z.number().int().positive(),
  contentType: z.string().max(200).default(""),
});

/**
 * Where should this file go? With Google Drive connected the server opens a
 * resumable Drive session and the browser sends chunks to /api/uploads/[id];
 * otherwise the browser uploads to Vercel Blob as before.
 */
export const POST = route(async (req: NextRequest) => {
  const me = await requireUser();
  const input = await readJson(req, Start);
  await requireMember(input.roomId, me.id);
  if (!(await getDriveSettings())) return NextResponse.json({ backend: "blob" });

  await limits.upload(me.id);
  if (input.size > MAX_UPLOAD_BYTES) throw badRequest(`File lebih dari ${formatBytes(MAX_UPLOAD_BYTES)}.`);
  const contentType = input.contentType || "application/octet-stream";
  const sessionUrl = await startDriveUpload({
    name: input.name,
    contentType,
    size: input.size,
    origin: { roomId: input.roomId, userId: me.id },
  });
  const [row] = await db
    .insert(driveUploads)
    .values({ userId: me.id, roomId: input.roomId, name: input.name, contentType, sizeBytes: input.size, sessionUrl })
    .returning({ id: driveUploads.id });
  return NextResponse.json({ backend: "gdrive", uploadId: row.id, chunkSize: DRIVE_CHUNK_BYTES }, { status: 201 });
});
