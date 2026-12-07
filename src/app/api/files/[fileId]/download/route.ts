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
import { driveDownload, driveIdOf, isDriveRef } from "@/server/drive";

/** RFC 6266 filename, with an ASCII fallback for old clients. */
function disposition(kind: "inline" | "attachment", name: string) {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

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

    if (isDriveRef(file.pathname)) {
      // Google Drive has no signed links for private files: stream it through
      // here (streamed responses are not bound by the function size limit).
      const upstream = await driveDownload(driveIdOf(file.pathname));
      if (!inline) await audit(me.id, "file.download", { type: "file", id: file.id, meta: { name: file.name } });
      const headers = new Headers({
        "content-type": inline ? file.contentType : "application/octet-stream",
        "content-disposition": disposition(inline ? "inline" : "attachment", file.name),
        "x-content-type-options": "nosniff",
        "cache-control": inline ? `private, max-age=${REDIRECT_CACHE_SEC}` : "private, no-store",
      });
      // Served from our own origin now, so lock the response down. Chrome's PDF
      // viewer does not run under a sandbox CSP, and PDFs cannot run page script.
      headers.set(
        "content-security-policy",
        file.contentType === "application/pdf"
          ? "frame-ancestors 'none'"
          : "sandbox; default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'",
      );
      const len = upstream.headers.get("content-length");
      if (len) headers.set("content-length", len);
      return new Response(upstream.body, { status: 200, headers });
    }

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
