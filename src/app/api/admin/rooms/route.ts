import { NextResponse } from "next/server";
import { route } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { listRoomsForAdmin, storageSummary } from "@/server/admin-queries";

export const GET = route(async () => {
  await requireAdmin();
  const [rooms, storage] = await Promise.all([listRoomsForAdmin(), storageSummary()]);
  return NextResponse.json({ rooms, storage });
});
