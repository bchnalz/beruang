import { NextResponse } from "next/server";
import { route } from "@/server/http";
import { requireUser } from "@/server/session";
import { listJoinableRooms } from "@/server/queries";

export const GET = route(async () => {
  const me = await requireUser();
  return NextResponse.json({ rooms: await listJoinableRooms(me.id) });
});
