import { NextResponse, type NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { roomMembers } from "@/db/schema";
import { readJson, route } from "@/server/http";
import { requireUser } from "@/server/session";
import { requireMember } from "@/server/access";

const Body = z.object({ notify: z.enum(["all", "mention", "none"]) });

/** Your notification level for one room. */
export const PUT = route(async (req: NextRequest, ctx: RouteContext<"/api/rooms/[roomId]/notify">) => {
  const me = await requireUser();
  const { roomId } = await ctx.params;
  await requireMember(roomId, me.id);
  const { notify } = await readJson(req, Body);
  await db
    .update(roomMembers)
    .set({ notify })
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, me.id)));
  return NextResponse.json({ ok: true });
});
