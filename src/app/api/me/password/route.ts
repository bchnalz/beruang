import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { APIError } from "better-auth/api";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { badRequest, readJson, route } from "@/server/http";
import { requireUser } from "@/server/session";
import { clearMustChangePassword } from "@/server/accounts";
import { audit } from "@/server/audit";
import { rateLimit } from "@/server/rate-limit";
import { passwordProblem } from "@/lib/passwords";

const Body = z.object({
  currentPassword: z.string().min(1, "Isi kata sandi saat ini."),
  newPassword: z.string().max(200, "Kata sandi baru maksimal 128 karakter."),
});

/** Change your own password; also completes the first-sign-in requirement. */
export const POST = route(async (req: Request) => {
  const me = await requireUser({ allowPendingPasswordChange: true });
  await rateLimit(`password:${me.id}`, 5, 300);
  const { currentPassword, newPassword } = await readJson(req, Body);
  if (currentPassword === newPassword) throw badRequest("Kata sandi baru harus berbeda dari yang lama.");
  const weak = passwordProblem(newPassword, me.username);
  if (weak) throw badRequest(weak);
  try {
    await auth.api.changePassword({
      body: { currentPassword, newPassword, revokeOtherSessions: true },
      headers: await headers(),
    });
  } catch (err) {
    if (err instanceof APIError) {
      const msg = String(err.message).toLowerCase().includes("password")
        ? "Kata sandi saat ini salah."
        : err.message;
      throw badRequest(msg);
    }
    throw err;
  }
  await clearMustChangePassword(me.id);
  await audit(me.id, "user.password_changed", { type: "user", id: me.id });
  return NextResponse.json({ ok: true });
});
