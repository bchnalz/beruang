import "server-only";
import { db } from "@/db";
import { auditLog } from "@/db/schema";

export type AuditAction =
  | "user.create"
  | "user.import"
  | "user.reset_password"
  | "user.unlock"
  | "user.deactivate"
  | "user.activate"
  | "user.role"
  | "user.update"
  | "user.password_changed"
  | "room.delete"
  | "room.member_remove"
  | "room.member_role"
  | "room.leave"
  | "file.download"
  | "file.forward"
  | "file.delete"
  | "message.delete"
  | "message.edit"
  | "storage.drive.connect"
  | "storage.drive.disconnect";

/** Record an action. Never fails the request it belongs to. */
export async function audit(
  actorId: string | null,
  action: AuditAction,
  target: { type?: string; id?: string; roomId?: string; meta?: Record<string, unknown> } = {},
) {
  try {
    await db.insert(auditLog).values({
      actorId,
      action,
      targetType: target.type ?? null,
      targetId: target.id ?? null,
      roomId: target.roomId ?? null,
      meta: target.meta ?? null,
    });
  } catch (err) {
    console.error("audit failed", action, err);
  }
}
