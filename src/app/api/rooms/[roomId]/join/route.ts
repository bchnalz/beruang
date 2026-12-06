import { NextResponse, type NextRequest } from "next/server";
import { forbidden, route } from "@/server/http";
import { requireUser } from "@/server/session";
import { getMembership } from "@/server/access";
import { joinRoom } from "@/server/mutations";

export const POST = route(
  async (_req: NextRequest, ctx: RouteContext<"/api/rooms/[roomId]/join">) => {
    const me = await requireUser();
    const { roomId } = await ctx.params;
    const { room, role } = await getMembership(roomId, me.id);
    if (!role) {
      if (room.isPrivate || room.isDirect) {
        throw forbidden("Ruangan ini privat. Minta admin untuk mengundang Anda.");
      }
      await joinRoom(roomId, me.id);
    }
    return NextResponse.json({ ok: true });
  },
);
