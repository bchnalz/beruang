/**
 * Single source of truth for product naming.
 *
 * "Rakit" is the internal codename (repo, packages, code). The name users see
 * is "Beruang" (Berkas Antar Ruangan). It is read from NEXT_PUBLIC_APP_NAME so it can change
 * without touching any other file.
 */
export const CODENAME = "rakit";

export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME?.trim() || "Beruang";

export const APP_TAGLINE = "Berkas Antar Ruangan: chat ruangan dan berbagi file untuk tim Anda.";

/** Largest file a member may upload, in bytes (default 15 MB). Bigger files go through a Google Drive link. Override with MAX_UPLOAD_MB. */
export const MAX_UPLOAD_BYTES =
  Number(process.env.NEXT_PUBLIC_MAX_UPLOAD_MB || process.env.MAX_UPLOAD_MB || 15) * 1024 * 1024;

/** Files older than this many days lose their blob (messages stay). 0 = keep forever. */
export const FILE_RETENTION_DAYS = Number(process.env.FILE_RETENTION_DAYS || 0);

/** Files above this size use multipart upload (Vercel recommends > 100 MB). */
export const MULTIPART_THRESHOLD_BYTES = 100 * 1024 * 1024;

/** How long a download link stays valid. */
export const DOWNLOAD_LINK_TTL_MS = 10 * 60 * 1000;

export const MESSAGE_PAGE_SIZE = 50;
