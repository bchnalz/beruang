import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { roomMembers } from "@/db/schema";
import { route } from "@/server/http";
import { requireUser } from "@/server/session";
import { createTokenRequest } from "@/server/realtime";

export const GET = route(async () => {
  const me = await requireUser();
  const rows = await db
    .select({ roomId: roomMembers.roomId })
    .from(roomMembers)
    .where(eq(roomMembers.userId, me.id));
  const tokenRequest = await createTokenRequest(
    me.id,
    rows.map((r) => r.roomId),
  );
  if (!tokenRequest) {
    return NextResponse.json({ disabled: true });
  }
  return NextResponse.json(tokenRequest);
});
