import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { readJson, route } from "@/server/http";
import { requireUser } from "@/server/session";
import { requireMember, requireRoomAdmin } from "@/server/access";
import { listRoomMembers } from "@/server/queries";
import { addMembers } from "@/server/mutations";

type Ctx = RouteContext<"/api/rooms/[roomId]/members">;

export const GET = route(async (_req: NextRequest, ctx: Ctx) => {
  const me = await requireUser();
  const { roomId } = await ctx.params;
  await requireMember(roomId, me.id);
  return NextResponse.json({ members: await listRoomMembers(roomId) });
});

const AddMembers = z.object({ userIds: z.array(z.string()).min(1).max(200) });

export const POST = route(async (req: NextRequest, ctx: Ctx) => {
  const me = await requireUser();
  const { roomId } = await ctx.params;
  await requireRoomAdmin(roomId, me.id);
  const { userIds } = await readJson(req, AddMembers);
  await addMembers(roomId, me.id, userIds);
  return NextResponse.json({ ok: true });
});
