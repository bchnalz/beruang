// Create (or reset) an admin account from the command line, for the very
// first admin or when every admin is locked out.
//
//   pnpm admin:create <username> "<Nama Lengkap>"
//
// Prints a temporary password that must be changed at first sign-in.
// Uses DATABASE_URL_UNPOOLED or DATABASE_URL (.env.local is read if present).
import { existsSync } from "node:fs";
import { randomUUID, getRandomValues } from "node:crypto";
import pg from "pg";
import { hashPassword } from "better-auth/crypto";
import { cleanDbUrl } from "./db-url.mjs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const [username, ...nameParts] = process.argv.slice(2);
const name = nameParts.join(" ").trim();
if (!username || !name || !/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username)) {
  console.error('Pakai: pnpm admin:create <username> "<Nama Lengkap>"  (username: 3–32 huruf kecil, angka, . _ -)');
  process.exit(1);
}

const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const chars = [...getRandomValues(new Uint32Array(12))].map((b) => alphabet[b % alphabet.length]);
const password = `${chars.slice(0, 4).join("")}-${chars.slice(4, 8).join("")}-${chars.slice(8).join("")}`;
const hash = await hashPassword(password);

const client = new pg.Client({ connectionString: cleanDbUrl(process.env.DATABASE_URL_UNPOOLED) || cleanDbUrl(process.env.DATABASE_URL) });
await client.connect();
try {
  await client.query("begin");
  const existing = await client.query('select id from "user" where username = $1', [username]);
  let id = existing.rows[0]?.id;
  if (id) {
    await client.query(
      'update "user" set role = \'admin\', must_change_password = true, deactivated_at = null, updated_at = now() where id = $1',
      [id],
    );
    await client.query("delete from account where user_id = $1 and provider_id = 'credential'", [id]);
    await client.query("delete from session where user_id = $1", [id]);
  } else {
    id = randomUUID();
    await client.query(
      `insert into "user" (id, name, email, email_verified, username, display_username, role, must_change_password)
       values ($1, $2, $3, false, $4, $4, 'admin', true)`,
      [id, name, `${username}@pengguna.beruang.invalid`, username],
    );
  }
  await client.query(
    `insert into account (id, account_id, provider_id, user_id, password, updated_at)
     values ($1, $2, 'credential', $2, $3, now())`,
    [randomUUID(), id, hash],
  );
  await client.query("commit");
  console.log(`${existing.rows.length ? "Admin di-reset" : "Admin dibuat"}: ${username}`);
  console.log(`Kata sandi sementara: ${password}`);
} catch (err) {
  await client.query("rollback");
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
