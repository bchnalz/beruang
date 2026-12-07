import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { readJson, route } from "@/server/http";
import { requireUser } from "@/server/session";
import { getMembership, requireMember, requireRoomAdmin } from "@/server/access";
import { badRequest, forbidden } from "@/server/http";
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

/**
 * Change a member's role. A room admin may only move people between member
 * and admin; making or unmaking an owner takes an owner (or a global admin).
 * DMs have no roles to change.
 */
export const PATCH = route(async (req: NextRequest, ctx: Ctx) => {
  const me = await requireUser();
  const { roomId, userId } = await ctx.params;
  const { room, role: myRole } = me.role === "admin" ? await getMembership(roomId, me.id) : await requireRoomAdmin(roomId, me.id);
  if (room.isDirect) throw badRequest("Peran di pesan langsung tidak bisa diubah.");
  const { role } = await readJson(req, Role);
  if (me.role !== "admin" && myRole !== "owner") {
    const { role: targetRole } = await getMembership(roomId, userId);
    if (role === "owner" || targetRole === "owner") {
      throw forbidden("Hanya pemilik ruangan yang bisa mengubah peran pemilik.");
    }
  }
  await setMemberRole(roomId, userId, role);
  await audit(me.id, "room.member_role", { type: "user", id: userId, roomId, meta: { role } });
  return NextResponse.json({ ok: true });
});
