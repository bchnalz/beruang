import { NextResponse } from "next/server";
import { z } from "zod";
import { readJson, route, badRequest } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { createAccounts } from "@/server/accounts";
import { listUsersForAdmin } from "@/server/admin-queries";
import { audit } from "@/server/audit";

export const GET = route(async () => {
  await requireAdmin();
  return NextResponse.json({ users: await listUsersForAdmin() });
});

const Create = z.object({
  username: z.string().min(1, "Username wajib diisi."),
  name: z.string().min(1, "Nama wajib diisi."),
  email: z.string().optional().nullable(),
  role: z.enum(["admin", "user"]).default("user"),
});

/** Create one account. The temporary password is returned once, never stored in plain text. */
export const POST = route(async (req: Request) => {
  const me = await requireAdmin();
  const input = await readJson(req, Create);
  const [result] = await createAccounts([input]);
  if (result.error) throw badRequest(result.error);
  await audit(me.id, "user.create", { type: "user", meta: { username: result.username, role: input.role } });
  return NextResponse.json({ result }, { status: 201 });
});
