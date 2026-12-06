import { NextResponse, type NextRequest } from "next/server";
import { route } from "@/server/http";
import { requireUser } from "@/server/session";
import { searchMessages } from "@/server/queries";

export const GET = route(async (req: NextRequest) => {
  const me = await requireUser();
  const q = (req.nextUrl.searchParams.get("q") ?? "").slice(0, 200);
  return NextResponse.json({ hits: await searchMessages(me.id, q) });
});
