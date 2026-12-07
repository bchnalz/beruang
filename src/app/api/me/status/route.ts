import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { roomMembers, user } from "@/db/schema";
import { readJson, route } from "@/server/http";
import { requireUser } from "@/server/session";
import { publishToRoom } from "@/server/realtime";

export const GET = route(async () => {
  const me = await requireUser();
  const [row] = await db.select({ statusText: user.statusText, dnd: user.dnd }).from(user).where(eq(user.id, me.id));
  return NextResponse.json(row);
});

const Status = z.object({
  statusText: z.string().trim().max(80, "Status maksimal 80 karakter.").nullable().optional(),
  dnd: z.boolean().optional(),
});

/** Set your status line and "do not disturb". Rooms you are in hear about the status. */
export const PATCH = route(async (req: Request) => {
  const me = await requireUser();
  const input = await readJson(req, Status);
  const patch: Partial<typeof user.$inferInsert> = {};
  if (input.statusText !== undefined) patch.statusText = input.statusText || null;
  if (input.dnd !== undefined) patch.dnd = input.dnd;
  if (Object.keys(patch).length) await db.update(user).set(patch).where(eq(user.id, me.id));
  if (input.statusText !== undefined) {
    const rooms = await db.select({ roomId: roomMembers.roomId }).from(roomMembers).where(eq(roomMembers.userId, me.id));
    await Promise.all(
      rooms.map((r) =>
        publishToRoom(r.roomId, { type: "user.status", userId: me.id, statusText: patch.statusText ?? null }),
      ),
    );
  }
  return NextResponse.json({ ok: true });
});
