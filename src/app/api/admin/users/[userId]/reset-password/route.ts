import { NextResponse, type NextRequest } from "next/server";
import { route } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { resetPassword } from "@/server/accounts";
import { audit } from "@/server/audit";

/** New temporary password; the person is signed out and must change it. */
export const POST = route(
  async (_req: NextRequest, ctx: RouteContext<"/api/admin/users/[userId]/reset-password">) => {
    const me = await requireAdmin();
    const { userId } = await ctx.params;
    const password = await resetPassword(userId);
    await audit(me.id, "user.reset_password", { type: "user", id: userId });
    return NextResponse.json({ password });
  },
);
