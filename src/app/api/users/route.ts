import { NextResponse } from "next/server";
import { route } from "@/server/http";
import { requireUser } from "@/server/session";
import { listDirectory } from "@/server/queries";

export const GET = route(async () => {
  const me = await requireUser();
  return NextResponse.json({ users: await listDirectory(me.id) });
});
