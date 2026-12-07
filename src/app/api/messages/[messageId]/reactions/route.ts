import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { messages } from "@/db/schema";
import { notFound, readJson, route } from "@/server/http";
import { requireUser } from "@/server/session";
import { requireMember } from "@/server/access";
import { toggleReaction } from "@/server/mutations";
import { limits } from "@/server/rate-limit";

const Body = z.object({ emoji: z.string().min(1).max(16) });

/** Toggle one of your reactions on a message. */
export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/messages/[messageId]/reactions">) => {
  const me = await requireUser();
  const { messageId } = await ctx.params;
  const [m] = await db.select({ roomId: messages.roomId }).from(messages).where(eq(messages.id, messageId));
  if (!m) throw notFound("Pesan tidak ditemukan.");
  await requireMember(m.roomId, me.id);
  await limits.message(me.id);
  const { emoji } = await readJson(req, Body);
  const { reactions } = await toggleReaction(messageId, me.id, emoji);
  return NextResponse.json({ reactions });
});
