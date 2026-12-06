import "server-only";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { unauthorized } from "./http";

export async function getCurrentUser() {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user ?? null;
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) throw unauthorized();
  return user;
}
