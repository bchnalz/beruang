import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";
import { cleanDbUrl } from "./src/db/url";

// Local development keeps secrets in .env.local (Next.js convention).
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: cleanDbUrl(process.env.DATABASE_URL_UNPOOLED) || cleanDbUrl(process.env.DATABASE_URL),
  },
});
