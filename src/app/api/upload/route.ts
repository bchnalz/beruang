import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { z } from "zod";
import { MAX_UPLOAD_BYTES } from "@/config/app";
import { badRequest, route } from "@/server/http";
import { requireUser } from "@/server/session";
import { requireMember } from "@/server/access";
import { roomUploadPrefix } from "@/lib/uploads";
import { limits } from "@/server/rate-limit";

const Payload = z.object({ roomId: z.string().min(1) });

/**
 * Issues short-lived client upload tokens. The browser then sends the file
 * straight to Vercel Blob, so the 4.5 MB function body limit never applies.
 */
export const POST = route(async (req: Request) => {
  const body = (await req.json()) as HandleUploadBody;
  const result = await handleUpload({
    body,
    request: req,
    onBeforeGenerateToken: async (pathname, clientPayload) => {
      const me = await requireUser();
      await limits.upload(me.id);
      let parsed: z.infer<typeof Payload>;
      try {
        parsed = Payload.parse(JSON.parse(clientPayload ?? "{}"));
      } catch {
        throw badRequest("Ruangan tujuan upload tidak valid.");
      }
      await requireMember(parsed.roomId, me.id);
      if (!pathname.startsWith(roomUploadPrefix(parsed.roomId, me.id))) {
        throw badRequest("Lokasi upload tidak valid.");
      }
      return {
        maximumSizeInBytes: MAX_UPLOAD_BYTES,
        addRandomSuffix: true,
        tokenPayload: JSON.stringify({ userId: me.id, roomId: parsed.roomId }),
      };
    },
    // Messages are created by the client right after upload (see
    // /api/rooms/[roomId]/messages), which verifies the blob with head().
    // This webhook only fires on deployed URLs, so it is just logged.
    onUploadCompleted: async ({ blob }) => {
      console.info("upload completed", blob.pathname);
    },
  });
  return NextResponse.json(result);
});
