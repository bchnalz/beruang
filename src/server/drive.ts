import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { HttpError } from "./http";

/**
 * Google Drive as file storage, on the admin's own Google account.
 *
 * An admin connects once with OAuth (scope drive.file: the app only sees the
 * files it creates). The refresh token and the folder id live in app_settings.
 * Members never get Drive access: uploads go through /api/uploads in chunks
 * and downloads are streamed back by /api/files/[id]/download after the usual
 * room check. A service account would not work here: it has no storage quota
 * in a personal Drive.
 */

const OAUTH = "https://oauth2.googleapis.com/token";
const AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
/** Overridable for local tests against a fake Drive. */
const API = process.env.GOOGLE_DRIVE_API_BASE || "https://www.googleapis.com";
const TOKEN_URL = process.env.GOOGLE_OAUTH_TOKEN_URL || OAUTH;
const SCOPES = ["https://www.googleapis.com/auth/drive.file", "openid", "email"];
const FOLDER_NAME = process.env.GOOGLE_DRIVE_FOLDER_NAME || "Beruang";
const KEY = "google_drive";

/** Chunks must be a multiple of 256 KiB, and stay under Vercel's 4.5 MB body limit. */
export const DRIVE_CHUNK_BYTES = 16 * 256 * 1024; // 4 MiB

/** Stored file refs: pathname `gdrive/<id>`, url `gdrive:<id>`. */
export const DRIVE_PREFIX = "gdrive/";
export const isDriveRef = (pathnameOrUrl: string) =>
  pathnameOrUrl.startsWith(DRIVE_PREFIX) || pathnameOrUrl.startsWith("gdrive:");
export const driveIdOf = (pathnameOrUrl: string) => pathnameOrUrl.replace(/^gdrive[:/]/, "");

export interface DriveSettings {
  refreshToken: string;
  folderId: string;
  email: string | null;
  connectedBy: string;
  connectedAt: string;
}

export const driveConfigured = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export async function getDriveSettings(): Promise<DriveSettings | null> {
  if (!driveConfigured()) return null;
  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, KEY));
  return (row?.value as unknown as DriveSettings | undefined) ?? null;
}

async function saveDriveSettings(value: DriveSettings | null) {
  if (!value) {
    await db.delete(appSettings).where(eq(appSettings.key, KEY));
    return;
  }
  const v = value as unknown as Record<string, unknown>;
  await db
    .insert(appSettings)
    .values({ key: KEY, value: v })
    .onConflictDoUpdate({ target: appSettings.key, set: { value: v, updatedAt: new Date() } });
}

export function driveAuthUrl(redirectUri: string, state: string) {
  const u = new URL(AUTH);
  u.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    // Always ask, so Google returns a refresh token even on a reconnect.
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  }).toString();
  return u.toString();
}

async function tokenRequest(params: Record<string, string>) {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      ...params,
    }),
  });
  const body = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    refresh_token?: string;
    id_token?: string;
    error?: string;
  };
  return { ok: res.ok, body };
}

let cached: { token: string; until: number; refresh: string } | null = null;

async function accessToken(settings: DriveSettings) {
  if (cached && cached.refresh === settings.refreshToken && cached.until > Date.now() + 60_000) return cached.token;
  const { ok, body } = await tokenRequest({ grant_type: "refresh_token", refresh_token: settings.refreshToken });
  if (!ok || !body.access_token) {
    console.error("google drive token refresh failed", body.error);
    throw new HttpError(
      503,
      body.error === "invalid_grant"
        ? "Koneksi Google Drive kedaluwarsa. Minta admin menghubungkan ulang di halaman Admin."
        : "Google Drive sedang tidak bisa dihubungi. Coba lagi sebentar.",
    );
  }
  cached = { token: body.access_token, until: Date.now() + (body.expires_in ?? 3600) * 1000, refresh: settings.refreshToken };
  return body.access_token;
}

async function driveFetch(settings: DriveSettings, path: string, init: RequestInit = {}) {
  const token = await accessToken(settings);
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${token}`);
  return fetch(`${API}${path}`, { ...init, headers });
}

async function ensureFolder(settings: Omit<DriveSettings, "folderId"> & { folderId?: string }) {
  const s = { ...settings, folderId: settings.folderId ?? "" } as DriveSettings;
  const res = await driveFetch(s, "/drive/v3/files?fields=id", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: FOLDER_NAME, mimeType: "application/vnd.google-apps.folder" }),
  });
  if (!res.ok) throw new HttpError(502, "Gagal membuat folder di Google Drive.");
  return ((await res.json()) as { id: string }).id;
}

/** OAuth callback: exchange the code, create the folder, store the connection. */
export async function connectDrive(code: string, redirectUri: string, adminId: string) {
  const { ok, body } = await tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri });
  if (!ok || !body.refresh_token) {
    throw new HttpError(400, "Google tidak memberi izin akses. Coba hubungkan lagi.");
  }
  let email: string | null = null;
  if (body.id_token) {
    try {
      // Straight from Google's token endpoint over TLS: no signature check needed for display.
      email = JSON.parse(Buffer.from(body.id_token.split(".")[1], "base64url").toString()).email ?? null;
    } catch {
      email = null;
    }
  }
  const base = { refreshToken: body.refresh_token, email, connectedBy: adminId, connectedAt: new Date().toISOString() };
  cached = body.access_token
    ? { token: body.access_token, until: Date.now() + (body.expires_in ?? 3600) * 1000, refresh: body.refresh_token }
    : null;
  const folderId = await ensureFolder(base);
  await saveDriveSettings({ ...base, folderId });
  return { email };
}

export async function disconnectDrive() {
  const s = await getDriveSettings();
  await saveDriveSettings(null);
  cached = null;
  if (s) {
    // Best effort: revoke so the token stops working at Google too. Files stay in Drive.
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(s.refreshToken)}`, { method: "POST" }).catch(
      () => {},
    );
  }
}

export async function requireDrive() {
  const s = await getDriveSettings();
  if (!s) throw new HttpError(503, "Google Drive belum terhubung.");
  return s;
}

/** Start a resumable upload session in the Beruang folder. Returns the session URL. */
export async function startDriveUpload(input: {
  name: string;
  contentType: string;
  size: number;
  origin: { roomId: string; userId: string };
}) {
  const s = await requireDrive();
  const res = await driveFetch(s, "/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,size,parents", {
    method: "POST",
    headers: {
      "content-type": "application/json; charset=UTF-8",
      "x-upload-content-type": input.contentType,
      "x-upload-content-length": String(input.size),
    },
    body: JSON.stringify({
      name: input.name,
      mimeType: input.contentType,
      parents: [s.folderId],
      appProperties: { beruangRoom: input.origin.roomId, beruangUser: input.origin.userId },
    }),
  });
  const location = res.headers.get("location");
  if (!res.ok || !location) {
    console.error("drive upload start failed", res.status, await res.text().catch(() => ""));
    throw new HttpError(502, "Google Drive menolak upload. Coba lagi.");
  }
  return location;
}

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size: string;
  parents?: string[];
}

/**
 * Send one chunk. Returns the file once Drive has every byte, otherwise null
 * (Drive answers 308 Resume Incomplete).
 */
export async function putDriveChunk(sessionUrl: string, chunk: ArrayBuffer, start: number, total: number) {
  const end = start + chunk.byteLength - 1;
  const res = await fetch(sessionUrl, {
    method: "PUT",
    headers: { "content-range": `bytes ${start}-${end}/${total}`, "content-length": String(chunk.byteLength) },
    body: chunk,
  });
  if (res.status === 308) return null;
  if (res.ok) return (await res.json()) as DriveFile;
  console.error("drive chunk failed", res.status, await res.text().catch(() => ""));
  throw new HttpError(502, "Upload ke Google Drive terputus. Coba lagi.");
}

export async function driveFileMeta(fileId: string) {
  const s = await requireDrive();
  const res = await driveFetch(s, `/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,size,parents,trashed`);
  if (!res.ok) return null;
  return { settings: s, file: (await res.json()) as DriveFile & { trashed?: boolean } };
}

/** The file's bytes as a stream, for the download route. */
export async function driveDownload(fileId: string) {
  const s = await requireDrive();
  const res = await driveFetch(s, `/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`);
  if (res.status === 404) throw new HttpError(410, "File ini sudah tidak ada di Google Drive.");
  if (!res.ok || !res.body) throw new HttpError(502, "Gagal mengambil file dari Google Drive.");
  return res;
}

/** Delete from Drive (permanently). Errors are logged: the cleanup cron retries. */
export async function deleteDriveFiles(ids: string[]) {
  if (!ids.length) return;
  const s = await getDriveSettings();
  if (!s) return;
  for (const id of ids) {
    try {
      const res = await driveFetch(s, `/drive/v3/files/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok && res.status !== 404) console.error("drive delete failed", id, res.status);
    } catch (err) {
      console.error("drive delete failed", id, err);
    }
  }
}
