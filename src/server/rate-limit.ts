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
