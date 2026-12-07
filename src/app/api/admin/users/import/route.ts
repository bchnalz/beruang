import { NextResponse } from "next/server";
import { z } from "zod";
import { readJson, route } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { createAccounts } from "@/server/accounts";
import { audit } from "@/server/audit";

const Import = z.object({
  users: z
    .array(
      z.object({
        username: z.string(),
        name: z.string(),
        email: z.string().optional().nullable(),
        role: z.enum(["admin", "user"]).optional(),
      }),
    )
    .min(1, "Daftar pengguna kosong.")
    .max(1000, "Maksimal 1.000 pengguna per import."),
});

/** Bulk-create accounts; each row reports its temporary password or its error. */
export const POST = route(async (req: Request) => {
  const me = await requireAdmin();
  const { users } = await readJson(req, Import);
  const results = await createAccounts(users);
  const created = results.filter((r) => r.password).length;
  await audit(me.id, "user.import", { meta: { created, failed: results.length - created } });
  return NextResponse.json({ results });
});
