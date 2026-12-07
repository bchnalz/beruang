import { NextResponse, type NextRequest } from "next/server";
import { route } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { resetPassword } from "@/server/accounts";
import { audit } from "@/server/audit";
import { clearLoginLocks } from "@/server/rate-limit";
import { db } from "@/db";
import { user } from "@/db/schema";
import { eq } from "drizzle-orm";

/** New temporary password; the person is signed out and must change it. */
export const POST = route(
  async (_req: NextRequest, ctx: RouteContext<"/api/admin/users/[userId]/reset-password">) => {
    const me = await requireAdmin();
    const { userId } = await ctx.params;
    const password = await resetPassword(userId);
    // A fresh password also opens a login lock, or the person still could not sign in.
    const [row] = await db.select({ username: user.username }).from(user).where(eq(user.id, userId));
    if (row?.username) await clearLoginLocks(row.username);
    await audit(me.id, "user.reset_password", { type: "user", id: userId });
    return NextResponse.json({ password });
  },
);
