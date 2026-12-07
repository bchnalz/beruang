import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { USERNAME_PATTERN } from "@/lib/usernames";
import { rateLimit } from "@/server/rate-limit";

/**
 * Signing secret. BETTER_AUTH_SECRET wins; without it, one is derived from
 * DATABASE_URL so a deploy needs only the database URL. Anyone holding that URL
 * already controls every account, so this adds no new exposure. Rotating the
 * database password signs everyone out, which is the safe direction.
 */
function authSecret() {
  const own = process.env.BETTER_AUTH_SECRET || process.env.AUTH_SECRET;
  if (own) return own;
  const db = process.env.DATABASE_URL;
  if (!db) return undefined;
  return createHash("sha256").update(`beruang-auth:${db}`).digest("base64url");
}

/** Public URL: BETTER_AUTH_URL, or the one Vercel provides for this deployment. */
const vercelHost =
  process.env.VERCEL_ENV === "production"
    ? process.env.VERCEL_PROJECT_PRODUCTION_URL
    : process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL;
const baseURL = process.env.BETTER_AUTH_URL || (vercelHost ? `https://${vercelHost}` : undefined);
const trustedOrigins = [process.env.VERCEL_PROJECT_PRODUCTION_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_URL]
  .filter(Boolean)
  .map((h) => `https://${h}`);

/**
 * Accounts are made by an admin (see /admin), never by sign-up. People sign
 * in with a username; email is optional and only kept for contact.
 */
export const auth = betterAuth({
  secret: authSecret(),
  baseURL,
  trustedOrigins,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
      rateLimit: schema.rateLimit,
    },
  }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  // Only username sign-in, password change and session endpoints are needed.
  disabledPaths: [
    "/sign-up/email",
    "/sign-in/email",
    "/is-username-available",
    "/request-password-reset",
    "/reset-password",
    "/change-email",
    "/delete-user",
    "/update-user",
    "/set-password",
    // No social sign-in, email verification or self-service deletion here.
    "/sign-in/social",
    "/link-social",
    "/unlink-account",
    "/get-access-token",
    "/refresh-token",
    "/account-info",
    "/send-verification-email",
    "/verify-email",
    "/delete-user/callback",
    "/update-session",
    "/verify-password",
  ],
  user: {
    additionalFields: {
      role: { type: "string", input: false, defaultValue: "user" },
      mustChangePassword: { type: "boolean", input: false, defaultValue: false },
      deactivatedAt: { type: "date", input: false, required: false },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 14,
    updateAge: 60 * 60 * 24,
    // No cookie cache: deactivating an account or resetting a password must
    // take effect on the very next request, not minutes later.
    cookieCache: { enabled: false },
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 100,
    // Per IP. A whole office often shares one public IP, so this is loose;
    // the per-username limit in hooks.before is the real brake on guessing.
    customRules: {
      "/sign-in/username": { window: 60, max: Number(process.env.AUTH_SIGNIN_PER_IP_PER_MIN || 30) },
      "/change-password": { window: 60, max: 10 },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-in/username") return;
      const username = String((ctx.body as { username?: unknown })?.username ?? "").toLowerCase().slice(0, 64);
      try {
        await rateLimit(`login:${username}`, 8, 300);
      } catch {
        throw new APIError("TOO_MANY_REQUESTS", {
          message: "Terlalu banyak percobaan masuk untuk akun ini. Coba lagi 5 menit lagi.",
        });
      }
    }),
  },
  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          const [row] = await db
            .select({ deactivatedAt: schema.user.deactivatedAt })
            .from(schema.user)
            .where(eq(schema.user.id, session.userId));
          if (!row || row.deactivatedAt) {
            throw new APIError("FORBIDDEN", {
              message: "Akun ini dinonaktifkan. Hubungi admin.",
            });
          }
          return { data: session };
        },
      },
    },
  },
  plugins: [
    username({
      minUsernameLength: 3,
      maxUsernameLength: 32,
      usernameValidator: (u) => USERNAME_PATTERN.test(u),
      immutableUsername: true,
    }),
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
