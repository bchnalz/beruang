import { NextResponse, type NextRequest } from "next/server";
import { forbidden, route } from "@/server/http";
import { requireUser } from "@/server/session";
import { requireMember } from "@/server/access";
import { deleteRoom } from "@/server/mutations";
import { audit } from "@/server/audit";

/** Delete a room: its owner, or a global admin. */
export const DELETE = route(
  async (_req: NextRequest, ctx: RouteContext<"/api/rooms/[roomId]">) => {
    const me = await requireUser();
    const { roomId } = await ctx.params;
    if (me.role !== "admin") {
      const { role, room } = await requireMember(roomId, me.id);
      if (role !== "owner" || room.isDirect) throw forbidden("Hanya pemilik ruangan yang bisa menghapusnya.");
    }
    await deleteRoom(roomId);
    await audit(me.id, "room.delete", { type: "room", id: roomId, roomId });
    return NextResponse.json({ ok: true });
  },
);
