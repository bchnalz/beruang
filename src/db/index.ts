import { Pool as NeonPool } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { Pool as PgPool } from "pg";
import * as schema from "./schema";
import { cleanDbUrl } from "./url";

const connectionString = cleanDbUrl(process.env.DATABASE_URL);

if (!connectionString && process.env.NEXT_PHASE !== "phase-production-build") {
  console.warn("DATABASE_URL belum diatur. Salin .env.example ke .env.local dan isi koneksi Neon.");
}

/**
 * Neon in production (serverless driver over WebSockets). A localhost URL uses
 * plain node-postgres so the app can run against a local Postgres in
 * development and tests. Both expose the same Drizzle query API.
 */
const isLocal = /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(connectionString);

function create() {
  if (isLocal) {
    return drizzlePg({ client: new PgPool({ connectionString }), schema }) as unknown as ReturnType<typeof neon>;
  }
  return neon();
}

function neon() {
  return drizzleNeon({ client: new NeonPool({ connectionString }), schema });
}

const globalForDb = globalThis as unknown as { __rakitDb?: ReturnType<typeof neon> };
export const db = (globalForDb.__rakitDb ??= create());
export { schema };
