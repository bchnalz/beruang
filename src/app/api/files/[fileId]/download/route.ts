import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { issueSignedToken, presignUrl } from "@vercel/blob";
import { db } from "@/db";
import { files } from "@/db/schema";
import { DOWNLOAD_LINK_TTL_MS } from "@/config/app";
import { forbidden, HttpError, notFound, route } from "@/server/http";
import { requireUser } from "@/server/session";
import { canAccessFile } from "@/server/access";
import { audit } from "@/server/audit";
import { canPreviewInline } from "@/lib/format";

/** How long the browser may reuse a redirect (shorter than the link's life). */
const REDIRECT_CACHE_SEC = Math.floor(DOWNLOAD_LINK_TTL_MS / 1000 / 2);

/**
 * Files live in a PRIVATE Blob store. After checking room membership we hand
 * out a presigned URL that expires in a few minutes, then redirect to it.
 * ?inline=1 previews in the browser, only for types that cannot run script
 * (images, PDF, audio, video, plain text). Everything else downloads.
 */
export const GET = route(
  async (req: NextRequest, ctx: RouteContext<"/api/files/[fileId]/download">) => {
    const me = await requireUser();
    const { fileId } = await ctx.params;
    const [file] = await db.select().from(files).where(eq(files.id, fileId));
    if (!file) throw notFound("File tidak ditemukan.");
    if (!(await canAccessFile(fileId, me.id))) throw forbidden("Anda tidak punya akses ke file ini.");
    if (file.deletedAt) throw new HttpError(410, "File ini sudah dihapus.");

    const inline = req.nextUrl.searchParams.get("inline") === "1" && canPreviewInline(file.contentType);
    const validUntil = Date.now() + DOWNLOAD_LINK_TTL_MS;
    const token = await issueSignedToken({
      pathname: file.pathname,
      operations: ["get"],
      validUntil,
    });
    const { presignedUrl } = await presignUrl(token, {
      operation: "get",
      pathname: file.pathname,
      validUntil,
      access: "private",
    });

    const url = new URL(presignedUrl);
    if (!inline) {
      url.searchParams.set("download", "1");
      await audit(me.id, "file.download", { type: "file", id: file.id, meta: { name: file.name } });
    }
    const res = NextResponse.redirect(url, { status: 302 });
    // Lets previews reuse the same signed URL instead of fetching the whole
    // file again on every render (each fetch is billed Blob transfer).
    if (inline) res.headers.set("Cache-Control", `private, max-age=${REDIRECT_CACHE_SEC}`);
    return res;
  },
);
