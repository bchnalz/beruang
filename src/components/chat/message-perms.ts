import type { MessageDTO } from "@/lib/types";

const EDIT_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Who may edit or delete a message: shared by the hover toolbar and the phone's long-press menu. */
export function messagePerms(
  m: MessageDTO,
  mine: boolean,
  ctx: { isAdmin: boolean; activeRoom: { role: string; isDirect: boolean } | null },
  now: number,
) {
  return {
    canEdit: mine && (m.kind === "text" || m.kind === "file") && now - new Date(m.createdAt).getTime() < EDIT_WINDOW_MS,
    canDelete: mine || ctx.isAdmin || (ctx.activeRoom?.role !== "member" && !ctx.activeRoom?.isDirect),
  };
}
