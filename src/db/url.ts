/**
 * Accept a connection string the way people actually paste it: Neon's
 * "Connect" box shows `psql 'postgresql://…'`, and env editors keep quotes or a
 * `DATABASE_URL=` prefix. Keep only the postgres:// URL. (Copy: scripts/db-url.mjs.)
 */
export function cleanDbUrl(raw: string | undefined) {
  if (!raw) return "";
  const m = raw.match(/postgres(?:ql)?:\/\/[^\s'"`]+/);
  return m ? m[0] : raw.trim();
}
