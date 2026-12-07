import "server-only";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { HttpError, forbidden, unauthorized } from "./http";

export async function getCurrentUser() {
  const session = await auth.api.getSession({ headers: await headers() });
  const user = session?.user;
  if (!user || user.deactivatedAt) return null;
  return user;
}

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

/**
 * Every API route starts here. An account that must still change its
 * temporary password can do nothing else until it has.
 */
export async function requireUser(opts: { allowPendingPasswordChange?: boolean } = {}) {
  const user = await getCurrentUser();
  if (!user) throw unauthorized();
  if (user.mustChangePassword && !opts.allowPendingPasswordChange) {
    throw new HttpError(403, "Ganti kata sandi sementara Anda dulu.", "must_change_password");
  }
  return user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "admin") throw forbidden("Hanya admin yang bisa melakukan ini.");
  return user;
}
