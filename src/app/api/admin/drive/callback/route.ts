import { NextResponse, type NextRequest } from "next/server";
import { route } from "@/server/http";
import { requireAdmin } from "@/server/session";
import { audit } from "@/server/audit";
import { connectDrive } from "@/server/drive";

const STATE_COOKIE = "beruang_drive_state";

/** Google redirects here after the admin allows access. */
export const GET = route(async (req: NextRequest) => {
  const me = await requireAdmin();
  const sp = req.nextUrl.searchParams;
  const back = (status: string) => {
    const res = NextResponse.redirect(new URL(`/admin?drive=${status}`, req.nextUrl.origin));
    res.cookies.delete({ name: STATE_COOKIE, path: "/api/admin/drive" });
    return res;
  };
  const state = req.cookies.get(STATE_COOKIE)?.value;
  if (!state || sp.get("state") !== state) return back("state");
  if (sp.get("error") || !sp.get("code")) return back("denied");
  try {
    const { email } = await connectDrive(sp.get("code")!, `${req.nextUrl.origin}/api/admin/drive/callback`, me.id);
    await audit(me.id, "storage.drive.connect", { meta: { email } });
    return back("ok");
  } catch (err) {
    console.error("drive connect failed", err);
    return back("error");
  }
});
