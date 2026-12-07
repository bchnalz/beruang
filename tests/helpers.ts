import { request, type APIRequestContext } from "@playwright/test";
import { pool, seedUser } from "./db";

export const BASE = process.env.TEST_BASE_URL ?? "http://localhost:3000";
export const ADMIN = { username: "admin", password: "admin-pass-123" };

let counter = 0;
export const uniq = (p: string) => `${p}${Date.now().toString(36)}${counter++}`;

/** A signed-in API client (cookies kept per context). */
export async function signIn(username: string, password: string): Promise<APIRequestContext> {
  const ctx = await request.newContext({ baseURL: BASE, extraHTTPHeaders: { origin: BASE } });
  const res = await ctx.post("/api/auth/sign-in/username", { data: { username, password } });
  if (!res.ok()) throw new Error(`sign-in ${username}: ${res.status()} ${await res.text()}`);
  return ctx;
}

/** A ready user (password already changed) and their API client. */
export async function newUser(prefix = "u") {
  const username = uniq(prefix);
  const password = "pass-" + username;
  const id = await seedUser(username, password);
  return { id, username, password, api: await signIn(username, password) };
}

export async function createRoom(api: APIRequestContext, name: string, isPrivate = true, memberIds: string[] = []) {
  const res = await api.post("/api/rooms", { data: { name, isPrivate, memberIds } });
  if (res.status() !== 201) throw new Error(`createRoom: ${res.status()} ${await res.text()}`);
  return (await res.json()).roomId as string;
}

export { pool };
