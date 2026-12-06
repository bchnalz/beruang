import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { messages, roomMembers, rooms } from "@/db/schema";
import { forbidden, notFound } from "./http";

export async function getMembership(roomId: string, userId: string) {
  const [row] = await db
    .select({ role: roomMembers.role, room: rooms })
    .from(rooms)
    .leftJoin(
      roomMembers,
      and(eq(roomMembers.roomId, rooms.id), eq(roomMembers.userId, userId)),
    )
    .where(eq(rooms.id, roomId))
    .limit(1);
  if (!row) throw notFound("Ruangan tidak ditemukan.");
  return { room: row.room, role: row.role };
}

/** The user must be a member of the room. */
export async function requireMember(roomId: string, userId: string) {
  const m = await getMembership(roomId, userId);
  if (!m.role) throw forbidden();
  return { room: m.room, role: m.role };
}

export async function requireRoomAdmin(roomId: string, userId: string) {
  const m = await requireMember(roomId, userId);
  if (m.role === "member") {
    throw forbidden("Hanya owner atau admin ruangan yang bisa melakukan ini.");
  }
  return m;
}

/**
 * A user may access a file if any message pointing at it lives in a room
 * they belong to. Forwarding therefore grants access room by room.
 */
export async function canAccessFile(fileId: string, userId: string) {
  const [row] = await db
    .select({ roomId: messages.roomId })
    .from(messages)
    .innerJoin(
      roomMembers,
      and(
        eq(roomMembers.roomId, messages.roomId),
        eq(roomMembers.userId, userId),
      ),
    )
    .where(eq(messages.fileId, fileId))
    .limit(1);
  return Boolean(row);
}

export async function memberRoomIds(userId: string, roomIds: string[]) {
  if (roomIds.length === 0) return new Set<string>();
  const rows = await db
    .select({ roomId: roomMembers.roomId })
    .from(roomMembers)
    .where(
      and(eq(roomMembers.userId, userId), inArray(roomMembers.roomId, roomIds)),
    );
  return new Set(rows.map((r) => r.roomId));
}
