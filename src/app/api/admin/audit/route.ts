import { NextResponse } from "next/server";
import { route } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { listAudit } from "@/server/admin-queries";

export const GET = route(async () => {
  await requireAdmin();
  return NextResponse.json({ entries: await listAudit() });
});
