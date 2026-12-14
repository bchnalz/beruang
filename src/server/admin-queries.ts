import "server-only";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditLog, rooms, user } from "@/db/schema";
import { isPlaceholderEmail } from "@/lib/usernames";
import { loginLockedUsernames } from "./rate-limit";

export interface AdminUser {
  id: string;
  username: string | null;
  name: string;
  email: string | null;
  role: string;
  mustChangePassword: boolean;
  deactivatedAt: string | null;
  createdAt: string;
  lastActiveAt: string | null;
  roomCount: number;
  /** Too many failed sign-ins: locked until an admin opens it or the hour passes. */
  loginLocked: boolean;
}

export async function listUsersForAdmin(): Promise<AdminUser[]> {
  const rows = await db
    .select({
      u: user,
      lastActiveAt: sql<Date | null>`(select max(s.updated_at) from session s where s.user_id = ${user.id})`,
      roomCount: sql<number>`(select count(*)::int from room_members rm where rm.user_id = ${user.id})`,
    })
    .from(user)
    .orderBy(user.name);
  const locked = await loginLockedUsernames(rows.flatMap(({ u }) => (u.username ? [u.username] : [])));
  return rows.map(({ u, lastActiveAt, roomCount }) => ({
    id: u.id,
    username: u.username,
    name: u.name,
    email: isPlaceholderEmail(u.email) ? null : u.email,
    role: u.role,
    mustChangePassword: u.mustChangePassword,
    deactivatedAt: u.deactivatedAt?.toISOString() ?? null,
    createdAt: u.createdAt.toISOString(),
    lastActiveAt: lastActiveAt ? new Date(lastActiveAt).toISOString() : null,
    roomCount,
    loginLocked: Boolean(u.username && locked.has(u.username)),
  }));
}

export interface AdminRoom {
  id: string;
  name: string;
  isPrivate: boolean;
  memberCount: number;
  messageCount: number;
  fileBytes: number;
  lastMessageAt: string;
  createdBy: string;
}

export async function listRoomsForAdmin(): Promise<AdminRoom[]> {
  const rows = await db
    .select({
      r: rooms,
      createdBy: user.name,
      memberCount: sql<number>`(select count(*)::int from room_members rm where rm.room_id = ${rooms.id})`,
      messageCount: sql<number>`(select count(*)::int from messages m where m.room_id = ${rooms.id})`,
      fileBytes: sql<number>`(select coalesce(sum(f.size_bytes), 0)::float8 from files f
        where f.deleted_at is null and f.id in (select m.file_id from messages m where m.room_id = ${rooms.id}))`,
    })
    .from(rooms)
    .innerJoin(user, eq(user.id, rooms.createdBy))
    .where(eq(rooms.isDirect, false))
    .orderBy(desc(rooms.lastMessageAt));
  return rows.map(({ r, createdBy, memberCount, messageCount, fileBytes }) => ({
    id: r.id,
    name: r.name,
    isPrivate: r.isPrivate,
    memberCount,
    messageCount,
    fileBytes: Number(fileBytes),
    lastMessageAt: r.lastMessageAt.toISOString(),
    createdBy,
  }));
}

export interface AdminAuditEntry {
  id: string;
  action: string;
  actorName: string | null;
  targetType: string | null;
  targetId: string | null;
  targetLabel: string | null;
  roomName: string | null;
  meta: Record<string, unknown> | null;
  createdAt: string;
}

export async function listAudit(limit = 200): Promise<AdminAuditEntry[]> {
  const rows = await db
    .select({
      a: auditLog,
      actorName: user.name,
      roomName: sql<string | null>`(select r.name from rooms r where r.id = ${auditLog.roomId} and not r.is_direct)`,
      targetLabel: sql<string | null>`case
        when ${auditLog.targetType} = 'user' then (select coalesce(t.username, t.name) from "user" t where t.id = ${auditLog.targetId})
        when ${auditLog.targetType} = 'file' then (select f.name from files f where f.id = ${auditLog.targetId})
        else null end`,
    })
    .from(auditLog)
    .leftJoin(user, eq(user.id, auditLog.actorId))
    .orderBy(desc(auditLog.createdAt))
    .limit(limit);
  return rows.map(({ a, actorName, roomName, targetLabel }) => ({
    id: a.id,
    action: a.action,
    actorName,
    targetType: a.targetType,
    targetId: a.targetId,
    targetLabel: targetLabel ?? (typeof a.meta?.name === "string" ? a.meta.name : null),
    roomName,
    meta: a.meta,
    createdAt: a.createdAt.toISOString(),
  }));
}

export async function storageSummary() {
  const [row] = await db.execute<{ files: number; bytes: number }>(
    sql`select count(*)::int as files, coalesce(sum(size_bytes), 0)::float8 as bytes from files where deleted_at is null`,
  ).then((r) => r.rows);
  return { files: Number(row?.files ?? 0), bytes: Number(row?.bytes ?? 0) };
}
