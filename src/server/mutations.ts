import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { files, messages, roomMembers, rooms, user } from "@/db/schema";
import type { MessageDTO } from "@/lib/types";
import { getMessageById } from "./queries";
import { publishToRoom, publishToUser } from "./realtime";
import { badRequest, notFound } from "./http";
import { memberRoomIds } from "./access";

function slugify(name: string) {
  const base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .slice(0, 48);
  return `${base || "ruangan"}-${crypto.randomUUID().slice(0, 6)}`;
}

export async function createRoom(input: {
  name: string;
  description?: string;
  isPrivate: boolean;
  createdBy: string;
  memberIds?: string[];
}) {
  const roomId = crypto.randomUUID();
  const memberIds = [...new Set((input.memberIds ?? []).filter((id) => id !== input.createdBy))];
  await db.transaction(async (tx) => {
    await tx.insert(rooms).values({
      id: roomId,
      name: input.name,
      slug: slugify(input.name),
      description: input.description || null,
      isPrivate: input.isPrivate,
      createdBy: input.createdBy,
    });
    await tx.insert(roomMembers).values([
      { roomId, userId: input.createdBy, role: "owner" as const },
      ...memberIds.map((userId) => ({ roomId, userId, role: "member" as const })),
    ]);
  });
  await Promise.all(
    memberIds.map((id) => publishToUser(id, { type: "room.added", roomId })),
  );
  return roomId;
}

export async function joinRoom(roomId: string, userId: string) {
  await db
    .insert(roomMembers)
    .values({ roomId, userId, role: "member" })
    .onConflictDoNothing();
  await postSystemMessage(roomId, userId, "bergabung ke ruangan");
}

export async function addMembers(roomId: string, actorId: string, userIds: string[]) {
  if (userIds.length === 0) return;
  const existing = await db
    .select({ id: user.id })
    .from(user)
    .where(inArray(user.id, userIds));
  if (existing.length !== userIds.length) throw notFound("Pengguna tidak ditemukan.");
  const inserted = await db
    .insert(roomMembers)
    .values(userIds.map((userId) => ({ roomId, userId, role: "member" as const })))
    .onConflictDoNothing()
    .returning({ userId: roomMembers.userId });
  for (const { userId } of inserted) {
    await publishToUser(userId, { type: "room.added", roomId });
  }
  if (inserted.length) {
    await postSystemMessage(
      roomId,
      actorId,
      `menambahkan ${inserted.length} anggota`,
    );
  }
}

/** One DM room per pair of people. */
export async function getOrCreateDirectRoom(me: string, other: string) {
  if (me === other) throw badRequest("Tidak bisa mengirim pesan ke diri sendiri.");
  const directKey = [me, other].sort().join(":");
  const [found] = await db
    .select({ id: rooms.id })
    .from(rooms)
    .where(eq(rooms.directKey, directKey))
    .limit(1);
  if (found) return found.id;

  const [peer] = await db.select({ id: user.id }).from(user).where(eq(user.id, other));
  if (!peer) throw notFound("Pengguna tidak ditemukan.");

  const roomId = crypto.randomUUID();
  await db.transaction(async (tx) => {
    await tx.insert(rooms).values({
      id: roomId,
      name: "dm",
      slug: `dm-${roomId}`,
      isPrivate: true,
      isDirect: true,
      directKey,
      createdBy: me,
    });
    await tx.insert(roomMembers).values([
      { roomId, userId: me, role: "owner" },
      { roomId, userId: other, role: "owner" },
    ]);
  });
  await publishToUser(other, { type: "room.added", roomId });
  return roomId;
}

async function insertMessage(values: typeof messages.$inferInsert): Promise<MessageDTO> {
  const [row] = await db.insert(messages).values(values).returning({ id: messages.id, createdAt: messages.createdAt });
  await db
    .update(rooms)
    .set({ lastMessageAt: row.createdAt })
    .where(eq(rooms.id, values.roomId));
  // The sender has read their own message.
  await db
    .update(roomMembers)
    .set({ lastReadAt: row.createdAt })
    .where(and(eq(roomMembers.roomId, values.roomId), eq(roomMembers.userId, values.senderId)));
  const dto = (await getMessageById(row.id))!;
  await publishToRoom(values.roomId, { type: "message.created", message: dto });
  return dto;
}

export function postTextMessage(roomId: string, senderId: string, body: string) {
  return insertMessage({ roomId, senderId, kind: "text", body });
}

export function postStickerMessage(roomId: string, senderId: string, stickerId: string) {
  return insertMessage({ roomId, senderId, kind: "sticker", body: stickerId });
}

export function postSystemMessage(roomId: string, senderId: string, body: string) {
  return insertMessage({ roomId, senderId, kind: "system", body });
}

export async function postFileMessage(input: {
  roomId: string;
  senderId: string;
  caption: string;
  blob: { url: string; pathname: string; contentType: string; size: number };
  name: string;
}) {
  const [file] = await db
    .insert(files)
    .values({
      pathname: input.blob.pathname,
      url: input.blob.url,
      name: input.name,
      contentType: input.blob.contentType || "application/octet-stream",
      sizeBytes: input.blob.size,
      uploadedBy: input.senderId,
    })
    .onConflictDoNothing({ target: files.pathname })
    .returning();
  if (!file) throw badRequest("File ini sudah dikirim.");
  return insertMessage({
    roomId: input.roomId,
    senderId: input.senderId,
    kind: "file",
    body: input.caption,
    fileId: file.id,
  });
}

/**
 * Forward a file to other rooms without re-uploading: each target room gets a
 * new message pointing at the same file row.
 */
export async function forwardFile(input: {
  fileId: string;
  fromRoomId: string;
  senderId: string;
  targetRoomIds: string[];
  note: string;
}) {
  const targets = [...new Set(input.targetRoomIds)].filter((id) => id !== input.fromRoomId);
  if (targets.length === 0) throw badRequest("Pilih minimal satu ruangan tujuan.");
  const allowed = await memberRoomIds(input.senderId, targets);
  const denied = targets.filter((id) => !allowed.has(id));
  if (denied.length) throw badRequest("Anda bukan anggota salah satu ruangan tujuan.");

  const [file] = await db.select({ id: files.id }).from(files).where(eq(files.id, input.fileId));
  if (!file) throw notFound("File tidak ditemukan.");

  const results: MessageDTO[] = [];
  for (const roomId of targets) {
    results.push(
      await insertMessage({
        roomId,
        senderId: input.senderId,
        kind: "file",
        body: input.note,
        fileId: input.fileId,
        forwardedFromRoomId: input.fromRoomId,
      }),
    );
  }
  return results;
}

export async function markRead(roomId: string, userId: string) {
  await db
    .update(roomMembers)
    .set({ lastReadAt: sql`now()` })
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)));
}
