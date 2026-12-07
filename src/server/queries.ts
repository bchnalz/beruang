import "server-only";
import { aliasedTable, and, desc, eq, gt, inArray, isNull, lt, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { files, messages, roomMembers, rooms, user } from "@/db/schema";
import type {
  MessageDTO,
  RoomFileDTO,
  RoomSummary,
  SearchHit,
  UserLite,
} from "@/lib/types";
import { MESSAGE_PAGE_SIZE } from "@/config/app";

const userLite = {
  id: user.id,
  name: user.name,
  username: user.username,
  image: user.image,
};

export async function listRoomsForUser(userId: string): Promise<RoomSummary[]> {
  const unread = sql<number>`(
    select count(*)::int from ${messages} m
    where m.room_id = ${rooms.id}
      and m.created_at > ${roomMembers.lastReadAt}
      and m.sender_id <> ${userId}
  )`;

  const rows = await db
    .select({ room: rooms, role: roomMembers.role, unread })
    .from(roomMembers)
    .innerJoin(rooms, eq(rooms.id, roomMembers.roomId))
    .where(eq(roomMembers.userId, userId))
    .orderBy(desc(rooms.lastMessageAt));

  // Resolve the other person of every DM in one query.
  const directIds = rows.filter((r) => r.room.isDirect).map((r) => r.room.id);
  const peers = new Map<string, UserLite>();
  if (directIds.length) {
    const peerRows = await db
      .select({ roomId: roomMembers.roomId, ...userLite })
      .from(roomMembers)
      .innerJoin(user, eq(user.id, roomMembers.userId))
      .where(
        and(
          inArray(roomMembers.roomId, directIds),
          ne(roomMembers.userId, userId),
        ),
      );
    for (const { roomId, ...p } of peerRows) peers.set(roomId, p);
  }

  return rows.map(({ room, role, unread }) => {
    const peer = peers.get(room.id) ?? null;
    return {
      id: room.id,
      name: room.isDirect ? (peer?.name ?? "Pesan langsung") : room.name,
      slug: room.slug,
      description: room.description,
      isPrivate: room.isPrivate,
      isDirect: room.isDirect,
      role,
      unread,
      lastMessageAt: room.lastMessageAt.toISOString(),
      peer,
    };
  });
}

const forwardedRoom = aliasedTable(rooms, "forwarded_room");

function messageQuery() {
  return db
    .select({
      message: messages,
      sender: userLite,
      file: files,
      forwardedRoom: { id: forwardedRoom.id, name: forwardedRoom.name },
    })
    .from(messages)
    .innerJoin(user, eq(user.id, messages.senderId))
    .leftJoin(files, eq(files.id, messages.fileId))
    .leftJoin(forwardedRoom, eq(forwardedRoom.id, messages.forwardedFromRoomId));
}

type MessageRow = Awaited<ReturnType<ReturnType<typeof messageQuery>["execute"]>>[number];

export function toMessageDTO(row: MessageRow): MessageDTO {
  const { message: m, sender, file, forwardedRoom: fr } = row;
  return {
    id: m.id,
    seq: m.seq,
    roomId: m.roomId,
    kind: m.kind,
    body: m.body,
    createdAt: m.createdAt.toISOString(),
    editedAt: m.editedAt?.toISOString() ?? null,
    sender,
    file: file
      ? {
          id: file.id,
          name: file.name,
          contentType: file.contentType,
          sizeBytes: file.sizeBytes,
          createdAt: file.createdAt.toISOString(),
          uploadedBy: file.uploadedBy,
          deleted: Boolean(file.deletedAt),
        }
      : null,
    forwardedFrom: fr?.id ? { id: fr.id, name: fr.name } : null,
  };
}

/**
 * A page of messages ordered by `seq`. `before` pages back in history;
 * `after` returns what came since (oldest first, used to resync after a
 * dropped connection).
 */
export async function getMessages(
  roomId: string,
  opts: { before?: number; after?: number; limit?: number } = {},
): Promise<MessageDTO[]> {
  const limit = Math.min(opts.limit ?? MESSAGE_PAGE_SIZE, 200);
  const conds = [eq(messages.roomId, roomId)];
  if (opts.before !== undefined) conds.push(lt(messages.seq, opts.before));
  if (opts.after !== undefined) {
    conds.push(gt(messages.seq, opts.after));
    const rows = await messageQuery().where(and(...conds)).orderBy(messages.seq).limit(limit);
    return rows.map(toMessageDTO);
  }
  const rows = await messageQuery()
    .where(and(...conds))
    .orderBy(desc(messages.seq))
    .limit(limit);
  return rows.reverse().map(toMessageDTO);
}

export async function getMessageById(id: string) {
  const [row] = await messageQuery().where(eq(messages.id, id)).limit(1);
  return row ? toMessageDTO(row) : null;
}

export async function getMessagesByIds(ids: string[]) {
  if (!ids.length) return [];
  const rows = await messageQuery().where(inArray(messages.id, ids)).orderBy(messages.seq);
  return rows.map(toMessageDTO);
}

export async function listRoomFiles(roomId: string): Promise<RoomFileDTO[]> {
  const rows = await db
    .select({ message: messages, file: files, sharedBy: userLite })
    .from(messages)
    .innerJoin(files, eq(files.id, messages.fileId))
    .innerJoin(user, eq(user.id, messages.senderId))
    .where(and(eq(messages.roomId, roomId), isNull(files.deletedAt)))
    .orderBy(desc(messages.seq))
    .limit(500);
  return rows.map(({ message, file, sharedBy }) => ({
    id: file.id,
    name: file.name,
    contentType: file.contentType,
    sizeBytes: file.sizeBytes,
    createdAt: file.createdAt.toISOString(),
    uploadedBy: file.uploadedBy,
    deleted: false,
    messageId: message.id,
    sharedAt: message.createdAt.toISOString(),
    sharedBy,
  }));
}

/** Full-text search over messages and file names in rooms the user belongs to. */
export async function searchMessages(
  userId: string,
  q: string,
): Promise<SearchHit[]> {
  const term = q.trim();
  if (!term) return [];
  const like = `%${term.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
  const rows = await messageQuery()
    .innerJoin(
      roomMembers,
      and(eq(roomMembers.roomId, messages.roomId), eq(roomMembers.userId, userId)),
    )
    .where(
      sql`${messages.kind} <> 'sticker' and (to_tsvector('simple', ${messages.body}) @@ websearch_to_tsquery('simple', ${term})
           or ${files.name} ilike ${like})`,
    )
    .orderBy(desc(messages.seq))
    .limit(40);

  if (rows.length === 0) return [];
  const names = new Map(
    (
      await db
        .select({ id: rooms.id, name: rooms.name, isDirect: rooms.isDirect })
        .from(rooms)
        .where(inArray(rooms.id, [...new Set(rows.map((r) => r.message.roomId))]))
    ).map((r) => [r.id, r.isDirect ? "Pesan langsung" : r.name]),
  );
  return rows.map((r) => ({
    message: toMessageDTO(r),
    roomName: names.get(r.message.roomId) ?? "",
  }));
}

export async function listDirectory(excludeUserId: string): Promise<UserLite[]> {
  return db
    .select(userLite)
    .from(user)
    .where(and(ne(user.id, excludeUserId), isNull(user.deactivatedAt)))
    .orderBy(user.name)
    .limit(500);
}

export async function listRoomMembers(roomId: string) {
  return db
    .select({ ...userLite, role: roomMembers.role })
    .from(roomMembers)
    .innerJoin(user, eq(user.id, roomMembers.userId))
    .where(eq(roomMembers.roomId, roomId))
    .orderBy(user.name);
}

/** Public rooms the user has not joined yet. */
export async function listJoinableRooms(userId: string) {
  return db
    .select({ id: rooms.id, name: rooms.name, description: rooms.description })
    .from(rooms)
    .where(
      and(
        eq(rooms.isPrivate, false),
        eq(rooms.isDirect, false),
        sql`not exists (select 1 from ${roomMembers} rm where rm.room_id = ${rooms.id} and rm.user_id = ${userId})`,
      ),
    )
    .orderBy(rooms.name)
    .limit(200);
}
