import "server-only";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { db } from "@/db";
import { account, session, user } from "@/db/schema";
import { USERNAME_PATTERN, normalizeUsername, placeholderEmail } from "@/lib/usernames";
import { badRequest, notFound } from "./http";
import { publishToUser } from "./realtime";

export type Role = "admin" | "user";

/** 12 characters without look-alikes (0/O, 1/l/I), grouped for reading aloud. */
export function generatePassword() {
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint32Array(12));
  const chars = [...bytes].map((b) => alphabet[b % alphabet.length]);
  return `${chars.slice(0, 4).join("")}-${chars.slice(4, 8).join("")}-${chars.slice(8).join("")}`;
}

export interface NewAccount {
  username: string;
  name: string;
  email?: string | null;
  role?: Role;
}

export function validateAccount(input: NewAccount) {
  const username = normalizeUsername(input.username);
  if (!USERNAME_PATTERN.test(username)) {
    return {
      error: `Username "${input.username}" tidak valid: 3–32 karakter, huruf kecil, angka, titik, minus, atau garis bawah.`,
    };
  }
  const name = input.name.trim();
  if (!name || name.length > 80) return { error: `Nama untuk "${username}" wajib diisi (maks. 80 karakter).` };
  const email = input.email?.trim().toLowerCase() || null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: `Email "${email}" tidak valid.` };
  return { value: { username, name, email, role: input.role ?? "user" } };
}

/**
 * Create accounts with temporary passwords. Every account must change its
 * password at first sign-in. Usernames or emails already taken are reported
 * per row; the rest are created.
 */
export async function createAccounts(inputs: NewAccount[]) {
  const results: { i: number; username: string; name: string; password?: string; error?: string }[] = [];
  const valid: { i: number; username: string; name: string; email: string | null; role: Role }[] = [];
  const seen = new Set<string>();
  inputs.forEach((input, i) => {
    const v = validateAccount(input);
    if ("error" in v) {
      results.push({ i, username: input.username, name: input.name, error: v.error });
    } else if (seen.has(v.value.username)) {
      results.push({ i, username: v.value.username, name: v.value.name, error: "Username dobel di daftar import." });
    } else {
      seen.add(v.value.username);
      valid.push({ i, ...(v.value as Omit<(typeof valid)[number], "i">) });
    }
  });

  const taken = new Set<string>();
  if (valid.length) {
    const rows = await db
      .select({ username: user.username, email: user.email })
      .from(user)
      .where(
        or(
          inArray(user.username, valid.map((v) => v.username)),
          inArray(user.email, valid.map((v) => v.email ?? placeholderEmail(v.username))),
        ),
      );
    for (const r of rows) {
      if (r.username) taken.add(r.username);
      taken.add(r.email);
    }
  }

  const fresh = valid.filter((v) => {
    const email = v.email ?? placeholderEmail(v.username);
    if (taken.has(v.username) || taken.has(email)) {
      results.push({ i: v.i, username: v.username, name: v.name, error: "Username atau email sudah dipakai." });
      return false;
    }
    return true;
  });

  // Hash in parallel chunks (scrypt is slow on purpose), then insert in one transaction.
  const prepared: { v: (typeof fresh)[number]; id: string; password: string; hash: string }[] = [];
  for (let k = 0; k < fresh.length; k += 25) {
    const chunk = fresh.slice(k, k + 25);
    prepared.push(
      ...(await Promise.all(
        chunk.map(async (v) => {
          const password = generatePassword();
          return { v, id: crypto.randomUUID(), password, hash: await hashPassword(password) };
        }),
      )),
    );
  }
  if (prepared.length) {
    await db.transaction(async (tx) => {
      await tx.insert(user).values(
        prepared.map(({ v, id }) => ({
          id,
          name: v.name,
          email: v.email ?? placeholderEmail(v.username),
          emailVerified: false,
          username: v.username,
          displayUsername: v.username,
          role: v.role,
          mustChangePassword: true,
        })),
      );
      await tx.insert(account).values(
        prepared.map(({ id, hash }) => ({
          id: crypto.randomUUID(),
          accountId: id,
          providerId: "credential",
          userId: id,
          password: hash,
          updatedAt: new Date(),
        })),
      );
    });
  }
  for (const { v, password } of prepared) results.push({ i: v.i, username: v.username, name: v.name, password });
  return results.sort((a, b) => a.i - b.i).map(({ i: _i, ...r }) => r);
}

async function requireAccount(userId: string) {
  const [row] = await db.select().from(user).where(eq(user.id, userId));
  if (!row) throw notFound("Pengguna tidak ditemukan.");
  return row;
}

/** Sign the person out everywhere: sessions and realtime. */
async function endSessions(userId: string) {
  await db.delete(session).where(eq(session.userId, userId));
  await publishToUser(userId, { type: "session.ended" });
}

export async function resetPassword(userId: string) {
  await requireAccount(userId);
  const password = generatePassword();
  const hash = await hashPassword(password);
  await db.transaction(async (tx) => {
    const updated = await tx
      .update(account)
      .set({ password: hash, updatedAt: new Date() })
      .where(and(eq(account.userId, userId), eq(account.providerId, "credential")))
      .returning({ id: account.id });
    if (!updated.length) {
      await tx.insert(account).values({
        id: crypto.randomUUID(),
        accountId: userId,
        providerId: "credential",
        userId,
        password: hash,
        updatedAt: new Date(),
      });
    }
    await tx.update(user).set({ mustChangePassword: true, updatedAt: new Date() }).where(eq(user.id, userId));
  });
  await endSessions(userId);
  return password;
}

export async function setDeactivated(actorId: string, userId: string, deactivated: boolean) {
  if (actorId === userId && deactivated) throw badRequest("Anda tidak bisa menonaktifkan akun sendiri.");
  const target = await requireAccount(userId);
  if (deactivated && target.role === "admin") await assertAnotherAdmin(userId);
  await db
    .update(user)
    .set({ deactivatedAt: deactivated ? new Date() : null, updatedAt: new Date() })
    .where(eq(user.id, userId));
  if (deactivated) await endSessions(userId);
}

export async function setRole(actorId: string, userId: string, role: Role) {
  if (actorId === userId && role !== "admin") throw badRequest("Anda tidak bisa mencabut peran admin sendiri.");
  const target = await requireAccount(userId);
  if (target.role === "admin" && role !== "admin") await assertAnotherAdmin(userId);
  await db.update(user).set({ role, updatedAt: new Date() }).where(eq(user.id, userId));
}

export async function updateProfile(userId: string, input: { name?: string; email?: string | null }) {
  const target = await requireAccount(userId);
  const patch: Partial<typeof user.$inferInsert> = { updatedAt: new Date() };
  if (input.name !== undefined) {
    const name = input.name.trim();
    if (!name || name.length > 80) throw badRequest("Nama wajib diisi (maks. 80 karakter).");
    patch.name = name;
  }
  if (input.email !== undefined) {
    const email = input.email?.trim().toLowerCase() || placeholderEmail(target.username ?? target.id);
    const [clash] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
    if (clash && clash.id !== userId) throw badRequest("Email sudah dipakai akun lain.");
    patch.email = email;
  }
  await db.update(user).set(patch).where(eq(user.id, userId));
}

async function assertAnotherAdmin(exceptId: string) {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(user)
    .where(sql`${user.role} = 'admin' and ${user.deactivatedAt} is null and ${user.id} <> ${exceptId}`);
  if (!row || row.n === 0) throw badRequest("Harus ada minimal satu admin aktif.");
}

export async function clearMustChangePassword(userId: string) {
  await db.update(user).set({ mustChangePassword: false, updatedAt: new Date() }).where(eq(user.id, userId));
}

export async function usersExist(ids: string[]) {
  if (!ids.length) return true;
  const rows = await db
    .select({ id: user.id })
    .from(user)
    .where(and(inArray(user.id, ids), sql`${user.deactivatedAt} is null`));
  return rows.length === new Set(ids).size;
}
