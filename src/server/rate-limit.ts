import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { tooMany } from "./http";

/**
 * Fixed-window counter in Postgres, so every serverless instance shares it.
 * Throws 429 when `key` was used more than `max` times in `windowSec`.
 */
export async function rateLimit(key: string, max: number, windowSec: number) {
  const now = Date.now();
  const windowStart = now - windowSec * 1000;
  const rows = await db.execute<{ count: number }>(sql`
    insert into rate_limit (id, key, count, last_request)
    values (${crypto.randomUUID()}, ${`app:${key}`}, 1, ${now})
    on conflict (key) do update set
      count = case when rate_limit.last_request < ${windowStart} then 1 else rate_limit.count + 1 end,
      last_request = case when rate_limit.last_request < ${windowStart} then ${now} else rate_limit.last_request end
    returning count
  `);
  const count = Number(rows.rows[0]?.count ?? 0);
  if (count > max) throw tooMany();
}

/** Limits per signed-in user, tuned for a busy person, not a script. */
export const limits = {
  message: (userId: string) => rateLimit(`msg:${userId}`, 60, 60),
  upload: (userId: string) => rateLimit(`upload:${userId}`, 60, 60),
  search: (userId: string) => rateLimit(`search:${userId}`, 40, 60),
  forward: (userId: string) => rateLimit(`forward:${userId}`, 20, 60),
};

/** Count one event in a fixed window without refusing anything. */
export async function countEvent(key: string, windowSec: number) {
  const now = Date.now();
  const windowStart = now - windowSec * 1000;
  await db.execute(sql`
    insert into rate_limit (id, key, count, last_request)
    values (${crypto.randomUUID()}, ${`app:${key}`}, 1, ${now})
    on conflict (key) do update set
      count = case when rate_limit.last_request < ${windowStart} then 1 else rate_limit.count + 1 end,
      last_request = case when rate_limit.last_request < ${windowStart} then ${now} else rate_limit.last_request end
  `);
}

/** Events counted for `key` in its current window (0 once the window has passed). */
export async function eventCount(key: string, windowSec: number) {
  const rows = await db.execute<{ count: number }>(sql`
    select count from rate_limit
    where key = ${`app:${key}`} and last_request >= ${Date.now() - windowSec * 1000}
  `);
  return Number(rows.rows[0]?.count ?? 0);
}

/**
 * Failed sign-ins. Per username and IP a short brake on guessing; per username
 * across all IPs a lock that lasts an hour unless an admin opens it sooner.
 * Only failures count, so a person who signs in fine is never slowed down.
 */
export const LOGIN = {
  perIp: { max: 8, windowSec: 5 * 60 },
  perAccount: { max: 20, windowSec: 60 * 60 },
  ipKey: (username: string, ip: string) => `login-ip:${username}:${ip}`,
  accountKey: (username: string) => `login:${username}`,
};

export async function loginLockedUsernames(usernames: string[]) {
  if (!usernames.length) return new Set<string>();
  const keys = usernames.map((u) => `app:${LOGIN.accountKey(u)}`);
  const rows = await db.execute<{ key: string }>(sql`
    select key from rate_limit
    where key in (${sql.join(keys.map((k) => sql`${k}`), sql`, `)})
      and count >= ${LOGIN.perAccount.max}
      and last_request >= ${Date.now() - LOGIN.perAccount.windowSec * 1000}
  `);
  return new Set(rows.rows.map((r) => r.key.slice(`app:${LOGIN.accountKey("")}`.length)));
}

/** Admin: open a locked account again (both the account lock and every per-IP brake). */
export async function clearLoginLocks(username: string) {
  await db.execute(sql`
    delete from rate_limit
    where key = ${`app:${LOGIN.accountKey(username)}`}
       or key like ${`app:${LOGIN.ipKey(username, "").replace(/[%_\\]/g, (c) => `\\${c}`)}%`}
  `);
}
