import { NextResponse } from "next/server";
import { and, inArray, isNull, lt, sql } from "drizzle-orm";
import { del, list } from "@vercel/blob";
import { db } from "@/db";
import { driveUploads, files } from "@/db/schema";
import { deleteDriveFiles } from "@/server/drive";
import { FILE_RETENTION_DAYS } from "@/config/app";
import { route, unauthorized } from "@/server/http";
import { deleteUnreferencedFiles, expireFiles } from "@/server/mutations";

const DAY = 24 * 60 * 60 * 1000;

/**
 * Daily housekeeping (vercel.json cron), protected by CRON_SECRET:
 * - blobs uploaded but never posted (tab closed, error) are deleted after a day;
 * - file rows no message points at are deleted with their blob;
 * - with FILE_RETENTION_DAYS set, older files are expired (messages stay);
 * - stale rate-limit counters are dropped.
 */
export const GET = route(async (req: Request) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) throw unauthorized();
  const report = { orphanBlobs: 0, unreferenced: 0, expired: 0 };

  // 1. Blobs with no file row.
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const cutoff = Date.now() - DAY;
    let cursor: string | undefined;
    do {
      const page = await list({ prefix: "rooms/", cursor, limit: 1000 });
      const old = page.blobs.filter((b) => b.uploadedAt.getTime() < cutoff);
      if (old.length) {
        const known = new Set(
          (
            await db
              .select({ pathname: files.pathname })
              .from(files)
              .where(inArray(files.pathname, old.map((b) => b.pathname)))
          ).map((r) => r.pathname),
        );
        const orphans = old.filter((b) => !known.has(b.pathname));
        if (orphans.length) {
          await del(orphans.map((b) => b.url));
          report.orphanBlobs += orphans.length;
        }
      }
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
  }

  // 1b. Google Drive uploads that never became a message (tab closed, error).
  const staleUploads = await db
    .select({ id: driveUploads.id, driveFileId: driveUploads.driveFileId })
    .from(driveUploads)
    .where(lt(driveUploads.createdAt, new Date(Date.now() - DAY)));
  if (staleUploads.length) {
    await deleteDriveFiles(staleUploads.flatMap((u) => (u.driveFileId ? [u.driveFileId] : [])));
    await db.delete(driveUploads).where(inArray(driveUploads.id, staleUploads.map((u) => u.id)));
    report.orphanBlobs += staleUploads.filter((u) => u.driveFileId).length;
  }

  // 2. File rows nobody points at.
  const unreferenced = await db
    .select({ id: files.id })
    .from(files)
    .where(sql`not exists (select 1 from messages m where m.file_id = ${files.id})`);
  report.unreferenced = await deleteUnreferencedFiles(unreferenced.map((r) => r.id));

  // 3. Retention.
  if (FILE_RETENTION_DAYS > 0) {
    const old = await db
      .select({ id: files.id })
      .from(files)
      .where(and(isNull(files.deletedAt), lt(files.createdAt, new Date(Date.now() - FILE_RETENTION_DAYS * DAY))))
      .limit(5000);
    await expireFiles(old.map((r) => r.id));
    report.expired = old.length;
  }

  // 4. Rate-limit rows older than a day.
  await db.execute(sql`delete from rate_limit where last_request < ${Date.now() - DAY}`);

  return NextResponse.json(report);
});
