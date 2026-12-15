import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { badRequest, route } from "@/server/http";
import { requireUser } from "@/server/session";
import { requireMember } from "@/server/access";
import { markRead } from "@/server/mutations";
import { listReadMarkers } from "@/server/queries";

type Ctx = RouteContext<"/api/rooms/[roomId]/read">;

/** How far the other members have read (for the ticks on my messages). */
export const GET = route(async (_req: NextRequest, ctx: Ctx) => {
  const me = await requireUser();
  const { roomId } = await ctx.params;
  await requireMember(roomId, me.id);
  return NextResponse.json({ reads: await listReadMarkers(roomId, me.id) });
});

const MarkRead = z.object({ seq: z.number().int().positive().optional() });

/** I have read this room, up to message `seq` when given, else up to now. */
export const POST = route(async (req: NextRequest, ctx: Ctx) => {
  const me = await requireUser();
  const { roomId } = await ctx.params;
  await requireMember(roomId, me.id);
  // The body is optional (older clients send none).
  const text = await req.text();
  let body: unknown = {};
  try {
    if (text) body = JSON.parse(text);
  } catch {
    throw badRequest("Data tidak valid.");
  }
  const { seq } = MarkRead.parse(body);
  await markRead(roomId, me.id, seq);
  return NextResponse.json({ ok: true });
});
