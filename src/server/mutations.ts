import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { del } from "@vercel/blob";
import { deleteDriveFiles, driveIdOf, isDriveRef } from "./drive";
import { db } from "@/db";
import { files, messageReactions, messages, roomMembers, rooms, user } from "@/db/schema";
import type { MessageDTO } from "@/lib/types";
import { getMessageById, getMessagesByIds, reactionsFor } from "./queries";
import { notifyNewMessages } from "./push";
import { REACTION_EMOJI } from "@/lib/reactions";
import { publishToRoom, publishToUser } from "./realtime";
import { badRequest, forbidden, notFound } from "./http";
import { memberRoomIds } from "./access";
import { usersExist } from "./accounts";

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
  if (!(await usersExist(memberIds))) throw notFound("Ada pengguna yang tidak ditemukan atau nonaktif.");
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
  await Promise.all(memberIds.map((id) => publishToUser(id, { type: "room.added", roomId })));
  return roomId;
}

export async function joinRoom(roomId: string, userId: string) {
  await db.insert(roomMembers).values({ roomId, userId, role: "member" }).onConflictDoNothing();
  await postSystemMessage(roomId, userId, "bergabung ke ruangan");
}

export async function addMembers(roomId: string, actorId: string, userIds: string[]) {
  if (userIds.length === 0) return;
  if (!(await usersExist(userIds))) throw notFound("Ada pengguna yang tidak ditemukan atau nonaktif.");
  const inserted = await db
    .insert(roomMembers)
    .values(userIds.map((userId) => ({ roomId, userId, role: "member" as const })))
    .onConflictDoNothing()
    .returning({ userId: roomMembers.userId });
  await Promise.all(inserted.map(({ userId }) => publishToUser(userId, { type: "room.added", roomId })));
  if (inserted.length) {
    await postSystemMessage(roomId, actorId, `menambahkan ${inserted.length} anggota`);
  }
}

/**
 * Take a person out of a room: by themselves (leave) or by a room admin.
 * The last owner cannot leave while other members remain.
 */
export async function removeMember(roomId: string, actorId: string, userId: string) {
  const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId));
  if (!room) throw notFound("Ruangan tidak ditemukan.");
  if (room.isDirect) throw badRequest("Pesan langsung tidak bisa ditinggalkan.");
  const members = await db
    .select({ userId: roomMembers.userId, role: roomMembers.role })
    .from(roomMembers)
    .where(eq(roomMembers.roomId, roomId));
  const target = members.find((m) => m.userId === userId);
  if (!target) throw notFound("Orang ini bukan anggota ruangan.");
  const owners = members.filter((m) => m.role === "owner");
  if (target.role === "owner" && owners.length === 1 && members.length > 1) {
    throw badRequest("Jadikan anggota lain pemilik dulu sebelum pemilik terakhir keluar.");
  }
  await db.delete(roomMembers).where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)));
  await publishToUser(userId, { type: "room.removed", roomId });
  if (members.length > 1) {
    const [name] = await db.select({ name: user.name }).from(user).where(eq(user.id, userId));
    await postSystemMessage(
      roomId,
      actorId,
      actorId === userId ? "keluar dari ruangan" : `mengeluarkan ${name?.name ?? "anggota"}`,
    );
  }
}

export async function setMemberRole(roomId: string, userId: string, role: "owner" | "admin" | "member") {
  const updated = await db
    .update(roomMembers)
    .set({ role })
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
    .returning({ userId: roomMembers.userId });
  if (!updated.length) throw notFound("Orang ini bukan anggota ruangan.");
}

/** Delete a room with all its messages. Files only shared there are cleaned up. */
export async function deleteRoom(roomId: string) {
  const members = await db
    .select({ userId: roomMembers.userId })
    .from(roomMembers)
    .where(eq(roomMembers.roomId, roomId));
  const fileIds = (
    await db
      .selectDistinct({ id: messages.fileId })
      .from(messages)
      .where(and(eq(messages.roomId, roomId), sql`${messages.fileId} is not null`))
  ).map((r) => r.id!);
  await db.delete(rooms).where(eq(rooms.id, roomId));
  await Promise.all(members.map((m) => publishToUser(m.userId, { type: "room.removed", roomId })));
  await deleteUnreferencedFiles(fileIds);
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

  if (!(await usersExist([other]))) throw notFound("Pengguna tidak ditemukan atau nonaktif.");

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

/**
 * Insert messages (one per room) in one transaction, bump each room and the
 * sender's read marker, then broadcast after commit.
 */
async function insertMessages(values: (typeof messages.$inferInsert)[]): Promise<MessageDTO[]> {
  if (!values.length) return [];
  const senderId = values[0].senderId;
  const roomIds = values.map((v) => v.roomId);
  const inserted = await db.transaction(async (tx) => {
    const rows = await tx
      .insert(messages)
      .values(values)
      .returning({ id: messages.id, createdAt: messages.createdAt });
    const at = rows[0].createdAt;
    await tx.update(rooms).set({ lastMessageAt: at }).where(inArray(rooms.id, roomIds));
    // The sender has read their own message.
    await tx
      .update(roomMembers)
      .set({ lastReadAt: at })
      .where(and(inArray(roomMembers.roomId, roomIds), eq(roomMembers.userId, senderId)));
    return rows;
  });
  const dtos = await getMessagesByIds(inserted.map((r) => r.id));
  await Promise.all(dtos.map((m) => publishToRoom(m.roomId, { type: "message.created", message: m })));
  notifyNewMessages(dtos);
  return dtos;
}

const insertMessage = async (values: typeof messages.$inferInsert) => (await insertMessages([values]))[0];

/** A reply must point at a message in the same room. */
async function checkReply(roomId: string, replyToId?: string | null) {
  if (!replyToId) return null;
  const [m] = await db
    .select({ roomId: messages.roomId })
    .from(messages)
    .where(eq(messages.id, replyToId));
  if (!m || m.roomId !== roomId) throw badRequest("Pesan yang dibalas tidak ditemukan di ruangan ini.");
  return replyToId;
}

export async function postTextMessage(roomId: string, senderId: string, body: string, replyToId?: string | null) {
  return insertMessage({ roomId, senderId, kind: "text", body, replyToId: await checkReply(roomId, replyToId) });
}

export async function postStickerMessage(roomId: string, senderId: string, stickerId: string, replyToId?: string | null) {
  return insertMessage({ roomId, senderId, kind: "sticker", body: stickerId, replyToId: await checkReply(roomId, replyToId) });
}


/** Add the reaction, or take it away if the person already gave it. */
export async function toggleReaction(messageId: string, userId: string, emoji: string) {
  if (!(REACTION_EMOJI as readonly string[]).includes(emoji)) throw badRequest("Reaksi tidak dikenal.");
  const [m] = await db.select({ roomId: messages.roomId }).from(messages).where(eq(messages.id, messageId));
  if (!m) throw notFound("Pesan tidak ditemukan.");
  const removed = await db
    .delete(messageReactions)
    .where(
      and(
        eq(messageReactions.messageId, messageId),
        eq(messageReactions.userId, userId),
        eq(messageReactions.emoji, emoji),
      ),
    )
    .returning({ emoji: messageReactions.emoji });
  if (!removed.length) {
    await db.insert(messageReactions).values({ messageId, userId, emoji }).onConflictDoNothing();
  }
  const reactions = (await reactionsFor([messageId])).get(messageId) ?? [];
  await publishToRoom(m.roomId, { type: "message.reactions", roomId: m.roomId, messageId, reactions });
  return { roomId: m.roomId, reactions };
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
  replyToId?: string | null;
}) {
  const replyToId = await checkReply(input.roomId, input.replyToId);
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
    replyToId,
  });
}

/**
 * Forward a file to other rooms without re-uploading: each target room gets a
 * new message pointing at the same file row. The file must really be in the
 * source room, and the sender must be a member of every target.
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

  const [source] = await db
    .select({ fileId: messages.fileId, deletedAt: files.deletedAt })
    .from(messages)
    .innerJoin(files, eq(files.id, messages.fileId))
    .innerJoin(
      roomMembers,
      and(eq(roomMembers.roomId, messages.roomId), eq(roomMembers.userId, input.senderId)),
    )
    .where(and(eq(messages.roomId, input.fromRoomId), eq(messages.fileId, input.fileId)))
    .limit(1);
  if (!source) throw notFound("File tidak ditemukan di ruangan ini.");
  if (source.deletedAt) throw badRequest("File ini sudah dihapus.");

  const allowed = await memberRoomIds(input.senderId, targets);
  if (targets.some((id) => !allowed.has(id))) throw forbidden("Anda bukan anggota salah satu ruangan tujuan.");

  return insertMessages(
    targets.map((roomId) => ({
      roomId,
      senderId: input.senderId,
      kind: "file" as const,
      body: input.note,
      fileId: input.fileId,
      forwardedFromRoomId: input.fromRoomId,
    })),
  );
}

/** Edit window for text messages. */
export const EDIT_WINDOW_MS = 24 * 60 * 60 * 1000;

export async function editMessage(messageId: string, actorId: string, body: string) {
  const [m] = await db.select().from(messages).where(eq(messages.id, messageId));
  if (!m) throw notFound("Pesan tidak ditemukan.");
  if (m.senderId !== actorId) throw forbidden("Hanya pengirim yang bisa mengedit pesan.");
  if (m.kind !== "text" && m.kind !== "file") throw badRequest("Pesan ini tidak bisa diedit.");
  if (m.kind === "text" && !body.trim()) throw badRequest("Pesan tidak boleh kosong.");
  if (Date.now() - m.createdAt.getTime() > EDIT_WINDOW_MS) throw badRequest("Pesan lebih dari 24 jam tidak bisa diedit.");
  await db.update(messages).set({ body, editedAt: new Date() }).where(eq(messages.id, messageId));
  const dto = (await getMessageById(messageId))!;
  await publishToRoom(m.roomId, { type: "message.updated", message: dto });
  return dto;
}

/**
 * Delete a message. The sender, a room owner/admin, or a global admin may.
 * When no message points at its file any more, the blob is deleted too.
 */
export async function deleteMessage(messageId: string, actor: { id: string; isAdmin: boolean }) {
  const [m] = await db.select().from(messages).where(eq(messages.id, messageId));
  if (!m) throw notFound("Pesan tidak ditemukan.");
  if (m.senderId !== actor.id && !actor.isAdmin) {
    const [membership] = await db
      .select({ role: roomMembers.role })
      .from(roomMembers)
      .where(and(eq(roomMembers.roomId, m.roomId), eq(roomMembers.userId, actor.id)));
    if (!membership || membership.role === "member") {
      throw forbidden("Hanya pengirim atau admin ruangan yang bisa menghapus pesan ini.");
    }
  }
  await db.delete(messages).where(eq(messages.id, messageId));
  await publishToRoom(m.roomId, { type: "message.deleted", roomId: m.roomId, messageId });
  if (m.fileId) await deleteUnreferencedFiles([m.fileId]);
  return m;
}

/** Remove blobs (and file rows) that no message points at any more. */
export async function deleteUnreferencedFiles(fileIds: string[]) {
  if (!fileIds.length) return 0;
  const orphans = await db
    .select({ id: files.id, url: files.url })
    .from(files)
    .where(
      and(
        inArray(files.id, fileIds),
        sql`not exists (select 1 from ${messages} m where m.file_id = ${files.id})`,
      ),
    );
  if (!orphans.length) return 0;
  await deleteBlobs(orphans.map((o) => o.url));
  await db.delete(files).where(inArray(files.id, orphans.map((o) => o.id)));
  return orphans.length;
}

/** Delete the blob of a file but keep messages: they show "file dihapus". */
export async function expireFiles(fileIds: string[]) {
  if (!fileIds.length) return;
  const rows = await db.select({ url: files.url }).from(files).where(inArray(files.id, fileIds));
  await deleteBlobs(rows.map((r) => r.url));
  await db.update(files).set({ deletedAt: new Date() }).where(inArray(files.id, fileIds));
}

async function deleteBlobs(all: string[]) {
  const drive = all.filter(isDriveRef);
  if (drive.length) await deleteDriveFiles(drive.map(driveIdOf));
  const urls = all.filter((u) => !isDriveRef(u));
  if (!urls.length || !process.env.BLOB_READ_WRITE_TOKEN) return;
  try {
    await del(urls);
  } catch (err) {
    // The cleanup cron retries blobs that no row points at.
    console.error("blob delete failed", err);
  }
}

/**
 * Move a member's read marker forward. With `seq`, up to that message (what
 * the screen actually showed), so a message that arrived a moment later is
 * not marked read by accident; without it, up to now. The marker never moves
 * back. The room hears about it, for the read ticks on the senders' screens.
 */
export async function markRead(roomId: string, userId: string, seq?: number) {
  // In SQL, not via a JS Date: timestamps carry microseconds that a Date would cut off.
  const at =
    seq === undefined
      ? sql`now()`
      : sql`(select ${messages.createdAt} from ${messages} where ${messages.roomId} = ${roomId} and ${messages.seq} = ${seq})`;
  const [row] = await db
    .update(roomMembers)
    .set({ lastReadAt: at })
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId), sql`${roomMembers.lastReadAt} < ${at}`))
    .returning({ lastReadAt: roomMembers.lastReadAt });
  if (!row) return null;
  const iso = row.lastReadAt.toISOString();
  await publishToRoom(roomId, { type: "room.read", roomId, userId, at: iso });
  return iso;
}
