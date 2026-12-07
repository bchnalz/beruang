// Same as src/db/url.ts: keep only the postgres:// URL from what was pasted
// (Neon's "Connect" box shows `psql 'postgresql://…'`; quotes and a
// `DATABASE_URL=` prefix also happen).
export function cleanDbUrl(raw) {
  if (!raw) return "";
  const m = raw.match(/postgres(?:ql)?:\/\/[^\s'"`]+/);
  return m ? m[0] : raw.trim();
}

/** Host and database only, safe to print in logs. */
export function describeDbUrl(url) {
  try {
    const u = new URL(url);
    return `${u.hostname}${u.pathname}`;
  } catch {
    return "(bukan URL postgres://)";
  }
}
