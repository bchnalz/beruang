import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { readJson, route } from "@/server/http";
import { requireUser } from "@/server/session";
import { requireMember } from "@/server/access";
import { deleteMessage, editMessage } from "@/server/mutations";
import { audit } from "@/server/audit";
import { limits } from "@/server/rate-limit";
import { db } from "@/db";
import { messages } from "@/db/schema";
import { eq } from "drizzle-orm";
import { notFound } from "@/server/http";

type Ctx = RouteContext<"/api/messages/[messageId]">;

async function roomOf(messageId: string) {
  const [m] = await db.select({ roomId: messages.roomId }).from(messages).where(eq(messages.id, messageId));
  if (!m) throw notFound("Pesan tidak ditemukan.");
  return m.roomId;
}

const Edit = z.object({
  body: z.string().trim().max(8000, "Pesan terlalu panjang."),
});

export const PATCH = route(async (req: NextRequest, ctx: Ctx) => {
  const me = await requireUser();
  const { messageId } = await ctx.params;
  await requireMember(await roomOf(messageId), me.id);
  await limits.message(me.id);
  const { body } = await readJson(req, Edit);
  const message = await editMessage(messageId, me.id, body);
  await audit(me.id, "message.edit", { type: "message", id: messageId, roomId: message.roomId });
  return NextResponse.json({ message });
});

export const DELETE = route(async (_req: NextRequest, ctx: Ctx) => {
  const me = await requireUser();
  const { messageId } = await ctx.params;
  const isAdmin = me.role === "admin";
  const roomId = await roomOf(messageId);
  if (!isAdmin) await requireMember(roomId, me.id);
  const m = await deleteMessage(messageId, { id: me.id, isAdmin });
  await audit(me.id, "message.delete", {
    type: "message",
    id: messageId,
    roomId,
    meta: { senderId: m.senderId, kind: m.kind, fileId: m.fileId, body: m.kind === "text" ? m.body.slice(0, 200) : undefined },
  });
  return NextResponse.json({ ok: true });
});
