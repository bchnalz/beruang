import { NextResponse } from "next/server";
import { z } from "zod";
import { readJson, route } from "@/server/http";
import { requireUser } from "@/server/session";
import { getOrCreateDirectRoom } from "@/server/mutations";

const Direct = z.object({ userId: z.string().min(1) });

export const POST = route(async (req: Request) => {
  const me = await requireUser();
  const { userId } = await readJson(req, Direct);
  const roomId = await getOrCreateDirectRoom(me.id, userId);
  return NextResponse.json({ roomId });
});
