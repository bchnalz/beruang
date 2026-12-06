import { expect, test } from "@playwright/test";
import { ADMIN, uniq } from "./helpers";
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
