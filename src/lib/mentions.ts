const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** `@username` as a whole word (an email address does not count). */
export function mentions(body: string, username: string | null | undefined) {
  if (!username) return false;
  return new RegExp(`(^|[^\\w.@])@${escapeRe(username)}(?![\\w-])`, "i").test(body);
}

/** `@semua` (or `@all`) notifies everyone in the room who has not muted it. */
export const mentionsEveryone = (body: string) => /(^|[^\w.@])@(semua|all)(?![\w-])/i.test(body);
