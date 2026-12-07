import { NextResponse, type NextRequest } from "next/server";
import { route } from "@/server/http";
import { requireUser } from "@/server/session";
import { searchMessages } from "@/server/queries";
import { limits } from "@/server/rate-limit";

export const GET = route(async (req: NextRequest) => {
  const me = await requireUser();
  await limits.search(me.id);
  const q = (req.nextUrl.searchParams.get("q") ?? "").slice(0, 200);
  return NextResponse.json({ hits: await searchMessages(me.id, q) });
});
