import { expect, request, test } from "@playwright/test";
import { ADMIN, BASE, newUser, signIn, uniq } from "./helpers";
import { seedUser } from "./db";

test("self sign-up is disabled", async () => {
  const ctx = await request.newContext({ baseURL: BASE, extraHTTPHeaders: { origin: BASE } });
  const res = await ctx.post("/api/auth/sign-up/email", {
    data: { email: `${uniq("x")}@example.com`, password: "12345678", name: "X" },
  });
  expect(res.status()).toBe(404);
});

test("wrong password is rejected, and repeated guesses are throttled per username", async () => {
  const { username } = await newUser("guess");
  const ctx = await request.newContext({ baseURL: BASE, extraHTTPHeaders: { origin: BASE } });
  const codes: number[] = [];
  for (let i = 0; i < 10; i++) {
    const res = await ctx.post("/api/auth/sign-in/username", { data: { username, password: "salah-salah" } });
    codes.push(res.status());
  }
  expect(codes[0]).toBe(401);
  expect(codes.at(-1)).toBe(429);
});

test("a temporary password must be changed before anything else", async () => {
  const username = uniq("temp");
  await seedUser(username, "sementara-123", { mustChange: true });
  const api = await signIn(username, "sementara-123");

  const blocked = await api.get("/api/rooms");
  expect(blocked.status()).toBe(403);
  expect((await blocked.json()).code).toBe("must_change_password");

  const wrong = await api.post("/api/me/password", { data: { currentPassword: "nope", newPassword: "baru-banget-1" } });
  expect(wrong.status()).toBe(400);

  const same = await api.post("/api/me/password", {
    data: { currentPassword: "sementara-123", newPassword: "sementara-123" },
  });
  expect(same.status()).toBe(400);

  const ok = await api.post("/api/me/password", { data: { currentPassword: "sementara-123", newPassword: "baru-banget-1" } });
  expect(ok.status()).toBe(200);
  expect((await api.get("/api/rooms")).status()).toBe(200);

  // The new password works, the old one does not.
  await signIn(username, "baru-banget-1");
  await expect(signIn(username, "sementara-123")).rejects.toThrow(/401/);
});

test("the user directory shows usernames, never emails", async () => {
  const { api } = await newUser("dir");
  const { users } = await (await api.get("/api/users")).json();
  expect(users.length).toBeGreaterThan(0);
  for (const u of users) expect(u).not.toHaveProperty("email");
  expect(users.some((u: { username: string }) => u.username === ADMIN.username)).toBe(true);
});
