import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { readJson, route } from "@/server/http";
import { requireUser } from "@/server/session";
import { requireMember, requireRoomAdmin } from "@/server/access";
import { removeMember, setMemberRole } from "@/server/mutations";
import { audit } from "@/server/audit";

type Ctx = RouteContext<"/api/rooms/[roomId]/members/[userId]">;

/** Leave a room (your own id) or, as a room owner/admin, remove someone. */
export const DELETE = route(async (_req: NextRequest, ctx: Ctx) => {
  const me = await requireUser();
  const { roomId, userId } = await ctx.params;
  const self = userId === me.id;
  if (self) await requireMember(roomId, me.id);
  else if (me.role !== "admin") await requireRoomAdmin(roomId, me.id);
  await removeMember(roomId, me.id, userId);
  await audit(me.id, self ? "room.leave" : "room.member_remove", { type: "user", id: userId, roomId });
  return NextResponse.json({ ok: true });
});

const Role = z.object({ role: z.enum(["owner", "admin", "member"]) });

export const PATCH = route(async (req: NextRequest, ctx: Ctx) => {
  const me = await requireUser();
  const { roomId, userId } = await ctx.params;
  if (me.role !== "admin") await requireRoomAdmin(roomId, me.id);
  const { role } = await readJson(req, Role);
  await setMemberRole(roomId, userId, role);
  return NextResponse.json({ ok: true });
});
