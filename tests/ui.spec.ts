import { expect, test } from "@playwright/test";
import { ADMIN, createRoom, newUser, uniq } from "./helpers";
import { seedUser } from "./db";

test("first sign-in forces a new password, then opens the chat", async ({ page }) => {
  const username = uniq("ui");
  await seedUser(username, "sementara-123", { mustChange: true });
  await page.goto("/masuk");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Kata sandi").fill("sementara-123");
  await page.getByRole("button", { name: "Masuk" }).click();
  await expect(page).toHaveURL(/ganti-password/);
  await page.getByLabel("Kata sandi sementara").fill("sementara-123");
  await page.getByLabel("Kata sandi baru", { exact: true }).fill("baru-banget-1");
  await page.getByLabel("Ulangi kata sandi baru").fill("baru-banget-1");
  await page.getByRole("button", { name: "Simpan kata sandi" }).click();
  await expect(page.getByPlaceholder("Cari ruangan, pesan, file").or(page.getByText("Cari ruangan, pesan, file"))).toBeVisible();
});

test("admin creates a user from the admin page and sees the temporary password", async ({ page }) => {
  await page.goto("/masuk");
  await page.getByLabel("Username").fill(ADMIN.username);
  await page.getByLabel("Kata sandi").fill(ADMIN.password);
  await page.getByRole("button", { name: "Masuk" }).click();
  await page.getByRole("link", { name: "Admin" }).click();
  await expect(page).toHaveURL(/\/admin/);
  await page.getByRole("button", { name: "Tambah pengguna" }).click();
  const username = uniq("baru");
  await page.getByLabel("Nama lengkap").fill("Pengguna Baru");
  await page.getByLabel("Username").fill(username);
  await page.getByRole("button", { name: "Buat akun" }).click();
  await expect(page.getByRole("dialog", { name: "Kata sandi sementara" })).toBeVisible();
  await expect(page.getByText(username).first()).toBeVisible();
});

test("my messages show ticks that turn blue once everyone has read them", async ({ page }) => {
  const a = await newUser("tka");
  const b = await newUser("tkb");
  const c = await newUser("tkc");
  const room = await createRoom(a.api, "Ruang centang", true, [b.id, c.id]);
  await a.api.post(`/api/rooms/${room}/messages`, { data: { kind: "text", body: "sudah dibaca?" } });
  await page.context().addCookies((await a.api.storageState()).cookies);
  await page.goto("/");
  await page.getByRole("button", { name: /Ruang centang/ }).first().click();

  await expect(page.getByText("sudah dibaca?")).toBeVisible();
  await expect(page.getByRole("img", { name: "Terkirim, belum dibaca" })).toBeVisible();
  const status = page.getByTestId("read-status");
  await expect(status).toHaveText("Terkirim");

  // Without realtime the page polls: the ticks follow within a round or two.
  await b.api.post(`/api/rooms/${room}/read`);
  await expect(page.getByRole("img", { name: "Dibaca 1 dari 2" })).toBeVisible({ timeout: 15_000 });
  await expect(status).toHaveText(`Dibaca oleh ${b.username} · 1 belum`);
  await c.api.post(`/api/rooms/${room}/read`);
  await expect(page.getByRole("img", { name: "Dibaca semua" })).toBeVisible({ timeout: 15_000 });
  await expect(status).toHaveText("Dibaca semua");
});
