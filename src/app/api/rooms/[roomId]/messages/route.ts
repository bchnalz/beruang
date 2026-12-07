import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { head } from "@vercel/blob";
import { badRequest, readJson, route } from "@/server/http";
import { requireUser } from "@/server/session";
import { requireMember } from "@/server/access";
import { getMessages } from "@/server/queries";
import { postFileMessage, postStickerMessage, postTextMessage } from "@/server/mutations";
import { getSticker } from "@/config/stickers";
import { roomUploadPrefix } from "@/lib/uploads";
import { limits } from "@/server/rate-limit";

type Ctx = RouteContext<"/api/rooms/[roomId]/messages">;

const parseSeq = (v: string | null) => {
  if (!v || !/^\d{1,18}$/.test(v)) return undefined;
  return Number(v);
};

export const GET = route(async (req: NextRequest, ctx: Ctx) => {
  const me = await requireUser();
  const { roomId } = await ctx.params;
  await requireMember(roomId, me.id);
  const sp = req.nextUrl.searchParams;
  const messages = await getMessages(roomId, {
    before: parseSeq(sp.get("before")),
    after: parseSeq(sp.get("after")),
  });
  return NextResponse.json({ messages });
});

const PostMessage = z.union([
  z.object({
    kind: z.literal("text"),
    body: z.string().trim().min(1, "Pesan kosong.").max(8000, "Pesan terlalu panjang."),
    replyToId: z.string().max(64).nullish(),
  }),
  z.object({
    kind: z.literal("sticker"),
    stickerId: z.string().min(1).max(200),
    replyToId: z.string().max(64).nullish(),
  }),
  z.object({
    kind: z.literal("file"),
    caption: z.string().trim().max(2000).default(""),
    name: z.string().trim().min(1).max(255),
    pathname: z.string().min(1),
    replyToId: z.string().max(64).nullish(),
  }),
]);

export const POST = route(async (req: NextRequest, ctx: Ctx) => {
  const me = await requireUser();
  const { roomId } = await ctx.params;
  await requireMember(roomId, me.id);
  await limits.message(me.id);
  const input = await readJson(req, PostMessage);

  if (input.kind === "text") {
    const message = await postTextMessage(roomId, me.id, input.body, input.replyToId);
    return NextResponse.json({ message }, { status: 201 });
  }

  if (input.kind === "sticker") {
    if (!getSticker(input.stickerId)) throw badRequest("Stiker tidak dikenal.");
    const message = await postStickerMessage(roomId, me.id, input.stickerId, input.replyToId);
    return NextResponse.json({ message }, { status: 201 });
  }

  // The upload token only allowed this user's prefix in this room, and we read
  // size/type from Blob itself rather than trusting the client.
  if (!input.pathname.startsWith(roomUploadPrefix(roomId, me.id))) {
    throw badRequest("Lokasi file tidak valid.");
  }
  const blob = await head(input.pathname).catch(() => null);
  if (!blob) throw badRequest("File belum selesai diunggah.");

  const message = await postFileMessage({
    roomId,
    senderId: me.id,
    caption: input.caption,
    name: input.name,
    replyToId: input.replyToId,
    blob: {
      url: blob.url,
      pathname: blob.pathname,
      contentType: blob.contentType,
      size: blob.size,
    },
  });
  return NextResponse.json({ message }, { status: 201 });
});
