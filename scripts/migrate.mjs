// Apply the SQL migrations in ./drizzle. Runs before every build (prebuild),
// so a Vercel deploy needs nothing but DATABASE_URL: no command from a laptop.
//
// - No DATABASE_URL (e.g. a local build without a database): skipped.
// - Neon's pooled URL (host "...-pooler...") is switched to the direct host,
//   because migrations should not run through the connection pooler.
// - Already-applied migrations are skipped; safe to run on every deploy.
import { existsSync } from "node:fs";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { cleanDbUrl, describeDbUrl } from "./db-url.mjs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const pooled = cleanDbUrl(process.env.DATABASE_URL_UNPOOLED) || cleanDbUrl(process.env.DATABASE_URL);
if (!pooled) {
  console.log("[migrate] DATABASE_URL belum diatur, migrasi dilewati.");
  process.exit(0);
}

let url = pooled;
try {
  const u = new URL(pooled);
  if (!process.env.DATABASE_URL_UNPOOLED && u.hostname.includes("-pooler.")) {
    u.hostname = u.hostname.replace("-pooler.", ".");
    url = u.toString();
  }
} catch {
  // Not a URL we can parse: use it as given.
}

const client = new pg.Client({ connectionString: url });
try {
  await client.connect();
  await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
  console.log("[migrate] Database sudah versi terbaru.");
} catch (err) {
  console.error("[migrate] Gagal menjalankan migrasi:", err instanceof Error ? err.message : err);
  console.error(`[migrate] Tujuan: ${describeDbUrl(url)} (dari ${process.env.DATABASE_URL_UNPOOLED ? "DATABASE_URL_UNPOOLED" : "DATABASE_URL"}).`);
  console.error("[migrate] Isi DATABASE_URL dengan connection string Neon yang diawali postgresql://");
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
