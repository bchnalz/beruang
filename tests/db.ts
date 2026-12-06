import pg from "pg";
import { hashPassword } from "better-auth/crypto";

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

/** Create an account directly (bypassing the API), ready to sign in. */
export async function seedUser(username: string, password: string, opts: { role?: "admin" | "user"; mustChange?: boolean } = {}) {
  const id = crypto.randomUUID();
  await pool.query(
    `insert into "user" (id, name, email, email_verified, username, display_username, role, must_change_password)
     values ($1, $2, $3, false, $4, $4, $5, $6)`,
    [id, username, `${username}@pengguna.beruang.invalid`, username, opts.role ?? "user", opts.mustChange ?? false],
  );
  await pool.query(
    `insert into account (id, account_id, provider_id, user_id, password, updated_at) values ($1, $2, 'credential', $2, $3, now())`,
    [crypto.randomUUID(), id, await hashPassword(password)],
  );
  return id;
}

/** A file row plus the message that shares it in a room (no real blob). */
export async function seedFile(roomId: string, senderId: string, name = "rahasia.pdf") {
  const fileId = crypto.randomUUID();
  await pool.query(
    `insert into files (id, pathname, url, name, content_type, size_bytes, uploaded_by)
     values ($1, $2, 'https://example.invalid/x', $3, 'application/pdf', 1234, $4)`,
    [fileId, `rooms/${roomId}/${senderId}/${fileId}.pdf`, name, senderId],
  );
  await pool.query(
    `insert into messages (id, room_id, sender_id, kind, file_id) values ($1, $2, $3, 'file', $4)`,
    [crypto.randomUUID(), roomId, senderId, fileId],
  );
  return fileId;
}

export async function resetDatabase() {
  await pool.query(
    `truncate table audit_log, rate_limit, messages, files, room_members, rooms, session, account, verification, "user" cascade`,
  );
}
