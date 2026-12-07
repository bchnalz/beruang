import { expect, request, test } from "@playwright/test";
import { ADMIN, BASE, newUser, signIn, uniq } from "./helpers";

test("only admins reach the admin API", async () => {
  const { api } = await newUser("plain");
  for (const path of ["/api/admin/users", "/api/admin/rooms", "/api/admin/audit"]) {
    expect((await api.get(path)).status()).toBe(403);
  }
  const anon = await request.newContext({ baseURL: BASE });
  expect((await anon.get("/api/admin/users")).status()).toBe(401);
});

test("import creates accounts with temporary passwords and reports bad rows", async () => {
  const admin = await signIn(ADMIN.username, ADMIN.password);
  const a = uniq("imp");
  const b = uniq("imp");
  const res = await admin.post("/api/admin/users/import", {
    data: {
      users: [
        { username: a, name: "Andi" },
        { username: "Bukan Valid", name: "X" },
        { username: b, name: "Bela", email: `${b}@kantor.test`, role: "admin" },
        { username: a, name: "Dobel" },
      ],
    },
  });
  expect(res.ok()).toBe(true);
  const { results } = await res.json();
  expect(results.map((r: { username: string }) => r.username)).toEqual([a, "Bukan Valid", b, a]);
  expect(results[0].password).toMatch(/^\w{4}-\w{4}-\w{4}$/);
  expect(results[1].error).toBeTruthy();
  expect(results[2].password).toBeTruthy();
  expect(results[3].error).toMatch(/dobel/i);

  // The new account must change its password first.
  const user = await signIn(a, results[0].password);
  expect((await (await user.get("/api/rooms")).json()).code).toBe("must_change_password");
});

test("deactivating signs the person out and blocks sign-in; reactivating restores it", async () => {
  const admin = await signIn(ADMIN.username, ADMIN.password);
  const u = await newUser("leaver");
  expect((await u.api.get("/api/rooms")).status()).toBe(200);

  expect((await admin.patch(`/api/admin/users/${u.id}`, { data: { active: false } })).ok()).toBe(true);
  expect((await u.api.get("/api/rooms")).status()).toBe(401);
  await expect(signIn(u.username, u.password)).rejects.toThrow(/403/);

  expect((await admin.patch(`/api/admin/users/${u.id}`, { data: { active: true } })).ok()).toBe(true);
  await signIn(u.username, u.password);
});

test("reset password issues a new temporary password and ends old sessions", async () => {
  const admin = await signIn(ADMIN.username, ADMIN.password);
  const u = await newUser("forgot");
  const res = await admin.post(`/api/admin/users/${u.id}/reset-password`);
  const { password } = await res.json();
  expect((await u.api.get("/api/rooms")).status()).toBe(401);
  await expect(signIn(u.username, u.password)).rejects.toThrow(/401/);
  const fresh = await signIn(u.username, password);
  expect((await (await fresh.get("/api/rooms")).json()).code).toBe("must_change_password");
});

test("an admin cannot deactivate or demote themselves", async () => {
  const admin = await signIn(ADMIN.username, ADMIN.password);
  const me = await (await admin.get("/api/auth/get-session")).json();
  expect((await admin.patch(`/api/admin/users/${me.user.id}`, { data: { active: false } })).status()).toBe(400);
  expect((await admin.patch(`/api/admin/users/${me.user.id}`, { data: { role: "user" } })).status()).toBe(400);
});

test("actions land in the audit log", async () => {
  const admin = await signIn(ADMIN.username, ADMIN.password);
  const u = await newUser("audited");
  await admin.post(`/api/admin/users/${u.id}/reset-password`);
  const { entries } = await (await admin.get("/api/admin/audit")).json();
  expect(entries.some((e: { action: string; targetId: string }) => e.action === "user.reset_password" && e.targetId === u.id)).toBe(true);
});
