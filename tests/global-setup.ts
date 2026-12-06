import { pool, resetDatabase, seedUser } from "./db";

export const ADMIN = { username: "admin", password: "admin-pass-123" };

export default async function globalSetup() {
  const url = process.env.DATABASE_URL ?? "";
  if (!/localhost|127\.0\.0\.1|@postgres[:/]/.test(url) && !process.env.ALLOW_TEST_DB_RESET) {
    throw new Error("Tests wipe the database: point DATABASE_URL at a local or CI database.");
  }
  await resetDatabase();
  await seedUser(ADMIN.username, ADMIN.password, { role: "admin" });
  await pool.end();
}
