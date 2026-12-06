import { NextResponse, type NextRequest } from "next/server";
import { route } from "@/server/http";
import { requireUser } from "@/server/session";
import { requireMember } from "@/server/access";
import { listRoomFiles } from "@/server/queries";

export const GET = route(
  async (_req: NextRequest, ctx: RouteContext<"/api/rooms/[roomId]/files">) => {
    const me = await requireUser();
    const { roomId } = await ctx.params;
    await requireMember(roomId, me.id);
    return NextResponse.json({ files: await listRoomFiles(roomId) });
  },
);
