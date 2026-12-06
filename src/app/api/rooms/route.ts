import { NextResponse } from "next/server";
import { z } from "zod";
import { readJson, route } from "@/server/http";
import { requireUser } from "@/server/session";
import { listRoomsForUser } from "@/server/queries";
import { createRoom } from "@/server/mutations";

export const GET = route(async () => {
  const me = await requireUser();
  return NextResponse.json({ rooms: await listRoomsForUser(me.id) });
});

const CreateRoom = z.object({
  name: z.string().trim().min(1, "Nama ruangan wajib diisi.").max(80, "Nama ruangan maksimal 80 karakter."),
  description: z.string().trim().max(280).optional(),
  isPrivate: z.boolean().default(false),
  memberIds: z.array(z.string()).max(500).optional(),
});

export const POST = route(async (req: Request) => {
  const me = await requireUser();
  const input = await readJson(req, CreateRoom);
  const roomId = await createRoom({ ...input, createdBy: me.id });
  return NextResponse.json({ roomId }, { status: 201 });
});
