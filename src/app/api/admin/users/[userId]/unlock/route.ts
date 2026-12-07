import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema";
import { notFound, route } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { clearLoginLocks } from "@/server/rate-limit";
import { audit } from "@/server/audit";

/** Open an account locked by failed sign-ins. The password stays as it is. */
export const POST = route(async (_req: NextRequest, ctx: RouteContext<"/api/admin/users/[userId]/unlock">) => {
  const me = await requireAdmin();
  const { userId } = await ctx.params;
  const [row] = await db.select({ username: user.username }).from(user).where(eq(user.id, userId));
  if (!row?.username) throw notFound("Pengguna tidak ditemukan.");
  await clearLoginLocks(row.username);
  await audit(me.id, "user.unlock", { type: "user", id: userId });
  return NextResponse.json({ ok: true });
});
