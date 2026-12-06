import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { readJson, route } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { setDeactivated, setRole, updateProfile } from "@/server/accounts";
import { audit } from "@/server/audit";

const Patch = z.object({
  name: z.string().optional(),
  email: z.string().nullable().optional(),
  role: z.enum(["admin", "user"]).optional(),
  active: z.boolean().optional(),
});

export const PATCH = route(
  async (req: NextRequest, ctx: RouteContext<"/api/admin/users/[userId]">) => {
    const me = await requireAdmin();
    const { userId } = await ctx.params;
    const input = await readJson(req, Patch);
    const target = { type: "user", id: userId };
    if (input.name !== undefined || input.email !== undefined) {
      await updateProfile(userId, { name: input.name, email: input.email });
      await audit(me.id, "user.update", target);
    }
    if (input.role) {
      await setRole(me.id, userId, input.role);
      await audit(me.id, "user.role", { ...target, meta: { role: input.role } });
    }
    if (input.active !== undefined) {
      await setDeactivated(me.id, userId, !input.active);
      await audit(me.id, input.active ? "user.activate" : "user.deactivate", target);
    }
    return NextResponse.json({ ok: true });
  },
);
