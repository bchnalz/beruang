import { NextResponse, type NextRequest } from "next/server";
import { badRequest, route } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { driveAuthUrl, driveConfigured } from "@/server/drive";

const STATE_COOKIE = "beruang_drive_state";

/** Start Google sign-in for Drive. The state cookie ties the callback to this admin's browser. */
export const GET = route(async (req: NextRequest) => {
  await requireAdmin();
  if (!driveConfigured()) throw badRequest("GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET belum diatur di Vercel.");
  const state = crypto.randomUUID();
  const redirectUri = `${req.nextUrl.origin}/api/admin/drive/callback`;
  const res = NextResponse.redirect(driveAuthUrl(redirectUri, state));
  res.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: req.nextUrl.protocol === "https:",
    sameSite: "lax",
    path: "/api/admin/drive",
    maxAge: 600,
  });
  return res;
});
