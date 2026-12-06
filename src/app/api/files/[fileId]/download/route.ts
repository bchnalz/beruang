import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { issueSignedToken, presignUrl } from "@vercel/blob";
import { db } from "@/db";
import { files } from "@/db/schema";
import { DOWNLOAD_LINK_TTL_MS } from "@/config/app";
import { forbidden, notFound, route } from "@/server/http";
import { requireUser } from "@/server/session";
import { canAccessFile } from "@/server/access";

/**
 * Files live in a PRIVATE Blob store. After checking room membership we hand
 * out a presigned URL that expires in a few minutes, then redirect to it.
 * ?inline=1 keeps the browser's preview instead of forcing a download.
 */
export const GET = route(
  async (req: NextRequest, ctx: RouteContext<"/api/files/[fileId]/download">) => {
    const me = await requireUser();
    const { fileId } = await ctx.params;
    const [file] = await db.select().from(files).where(eq(files.id, fileId));
    if (!file) throw notFound("File tidak ditemukan.");
    if (!(await canAccessFile(fileId, me.id))) throw forbidden("Anda tidak punya akses ke file ini.");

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
    if (req.nextUrl.searchParams.get("inline") !== "1") {
      url.searchParams.set("download", "1");
    }
    return NextResponse.redirect(url, { status: 302 });
  },
);
