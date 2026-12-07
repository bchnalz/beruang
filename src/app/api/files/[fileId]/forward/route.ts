import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { readJson, route } from "@/server/http";
import { requireUser } from "@/server/session";
import { audit } from "@/server/audit";
import { limits } from "@/server/rate-limit";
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
    await limits.forward(me.id);
    const input = await readJson(req, Forward);
    // forwardFile checks the file is really in fromRoomId and that you are a
    // member there and in every target room.
    const messages = await forwardFile({ ...input, fileId, senderId: me.id });
    await audit(me.id, "file.forward", {
      type: "file",
      id: fileId,
      roomId: input.fromRoomId,
      meta: { to: messages.map((m) => m.roomId) },
    });
    return NextResponse.json({ count: messages.length });
  },
);
