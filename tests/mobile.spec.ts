import { expect, test } from "@playwright/test";
import { createRoom, newUser } from "./helpers";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test("on a phone the room list comes first, a room opens full screen, and back returns to the list", async ({ page }) => {
  const u = await newUser("hp");
  const roomId = await createRoom(u.api, "Ruang HP");
  await u.api.post(`/api/rooms/${roomId}/messages`, { data: { kind: "text", body: "halo dari ponsel" } });
  await page.context().addCookies((await u.api.storageState()).cookies);

  await page.goto("/");
  const row = page.getByRole("button", { name: /Ruang HP/ }).filter({ visible: true });
  await expect(row).toBeVisible();
  await expect(page.getByPlaceholder(/Tulis pesan/)).toBeHidden();

  await row.click();
  await expect(page.getByText("halo dari ponsel")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Navigasi utama" })).toBeHidden();

  // Hold a bubble: the message menu opens as a sheet.
  const bubble = page.getByText("halo dari ponsel");
  const box = (await bubble.boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: box.x + 10, y: box.y + 5 }] });
  await page.waitForTimeout(700);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(page.getByRole("button", { name: "Balas" })).toBeVisible();
  await page.keyboard.press("Escape");

  // The system back gesture leaves the room.
  await page.goBack();
  await expect(row).toBeVisible();
});
