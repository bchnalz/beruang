import "server-only";
import { sql } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { db } from "@/db";
import { account, user } from "@/db/schema";
import { USERNAME_PATTERN, normalizeUsername, placeholderEmail } from "@/lib/usernames";
import { HttpError, badRequest } from "./http";
import { passwordProblem } from "@/lib/passwords";

/** True until the first account exists: only then is /setup open. */
export async function needsSetup() {
  const rows = await db.select({ one: sql<number>`1` }).from(user).limit(1);
  return rows.length === 0;
}

/**
 * Create the first admin from the browser. Locked with an advisory lock and a
 * re-check inside the transaction, so two people racing for /setup cannot both
 * become admin; once any account exists this always refuses.
 */
export async function createFirstAdmin(input: { username: string; name: string; password: string }) {
  const username = normalizeUsername(input.username);
  const name = input.name.trim();
  if (!USERNAME_PATTERN.test(username)) {
    throw badRequest("Username 3–32 karakter: huruf kecil, angka, titik, strip, atau garis bawah.");
  }
  if (!name) throw badRequest("Nama wajib diisi.");
  const weak = passwordProblem(input.password, username);
  if (weak) throw badRequest(weak);

  const hash = await hashPassword(input.password);
  const id = crypto.randomUUID();
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('beruang-setup'))`);
    const existing = await tx.select({ one: sql<number>`1` }).from(user).limit(1);
    if (existing.length) throw new HttpError(409, "Admin pertama sudah dibuat. Silakan masuk.");
    await tx.insert(user).values({
      id,
      name,
      email: placeholderEmail(username),
      username,
      displayUsername: username,
      role: "admin",
      mustChangePassword: false,
    });
    await tx.insert(account).values({
      id: crypto.randomUUID(),
      accountId: id,
      providerId: "credential",
      userId: id,
      password: hash,
      updatedAt: new Date(),
    });
  });
  return { username };
}
