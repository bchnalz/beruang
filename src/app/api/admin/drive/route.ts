import { NextResponse } from "next/server";
import { route } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { audit } from "@/server/audit";
import { disconnectDrive, driveConfigured, getDriveSettings } from "@/server/drive";

/** Storage status for the admin page. */
export const GET = route(async () => {
  await requireAdmin();
  const s = await getDriveSettings();
  return NextResponse.json({
    configured: driveConfigured(),
    blob: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
    drive: s ? { email: s.email, connectedAt: s.connectedAt, folderId: s.folderId } : null,
  });
});

/** Stop using Drive for new uploads. Files already in Drive stay there but can no longer be downloaded here. */
export const DELETE = route(async () => {
  const me = await requireAdmin();
  await disconnectDrive();
  await audit(me.id, "storage.drive.disconnect", {});
  return NextResponse.json({ ok: true });
});
