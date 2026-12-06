import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { readJson, route } from "@/server/http";
import { requireUser } from "@/server/session";
import { requireMember } from "@/server/access";
import { forwardFile } from "@/server/mutations";

const Forward = z.object({
  fromRoomId: z.string().min(1),
  targetRoomIds: z.array(z.string()).min(1, "Pilih minimal satu ruangan tujuan.").max(50),
  note: z.string().trim().max(2000).default(""),
});

export const POST = route(
  async (req: NextRequest, ctx: RouteContext<"/api/files/[fileId]/forward">) => {
    const me = await requireUser();
    const { fileId } = await ctx.params;
    const input = await readJson(req, Forward);
    // You can only forward what you can see: the file must be in a room you're in.
    await requireMember(input.fromRoomId, me.id);
    const messages = await forwardFile({ ...input, fileId, senderId: me.id });
    return NextResponse.json({ count: messages.length });
  },
);
