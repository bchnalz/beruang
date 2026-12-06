import { NextResponse, type NextRequest } from "next/server";
import { route } from "@/server/http";
import { requireUser } from "@/server/session";
import { requireMember } from "@/server/access";
import { markRead } from "@/server/mutations";

export const POST = route(
  async (_req: NextRequest, ctx: RouteContext<"/api/rooms/[roomId]/read">) => {
    const me = await requireUser();
    const { roomId } = await ctx.params;
    await requireMember(roomId, me.id);
    await markRead(roomId, me.id);
    return NextResponse.json({ ok: true });
  },
);
