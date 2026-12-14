import { expect, test } from "@playwright/test";
import { createRoom, newUser } from "./helpers";

/**
 * Without a realtime key the page polls. A message in a room that is not open
 * must still chime and show a desktop notification, and keep doing so while
 * the tab is hidden.
 */
test("a new message in another room shows a notification and chimes, also with the tab hidden", async ({
  page,
}) => {
  const a = await newUser("notifa");
  const b = await newUser("notifb");
  // A's open room, so the DM below arrives somewhere A is not looking.
  await createRoom(a.api, "Ruang tenang");
  const { roomId: dm } = await (await b.api.post("/api/direct", { data: { userId: a.id } })).json();
  await b.api.post(`/api/rooms/${dm}/messages`, { data: { kind: "text", body: "pesan awal" } });

  await page.addInitScript(() => {
    const w = window as unknown as { __shown: { title: string; body?: string }[]; __tones: number };
    w.__shown = [];
    w.__tones = 0;
    // Record instead of showing: headless Chromium has no notification centre,
    // and its permission state differs between builds, so report "granted".
    ServiceWorkerRegistration.prototype.showNotification = async function (title, opts) {
      w.__shown.push({ title, body: opts?.body });
    };
    class Fake extends EventTarget {
      static permission: NotificationPermission = "granted";
      static requestPermission = async () => "granted" as NotificationPermission;
      onclick: null | (() => void) = null;
      constructor(title: string, opts?: NotificationOptions) {
        super();
        w.__shown.push({ title, body: opts?.body });
      }
      close() {}
    }
    (window as unknown as { Notification: unknown }).Notification = Fake;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      w.__tones++;
      return start.apply(this, args);
    };
  });

  await page.goto("/masuk");
  await page.getByLabel("Username").fill(a.username);
  await page.getByLabel("Kata sandi").fill(a.password);
  await page.getByRole("button", { name: "Masuk" }).click();
  await page.getByRole("button", { name: /Ruang tenang/ }).first().click();
  // Polling has started: the room list is fetched again after the first load.
  await page.waitForResponse((r) => new URL(r.url()).pathname === "/api/rooms" && r.request().method() === "GET");

  await b.api.post(`/api/rooms/${dm}/messages`, { data: { kind: "text", body: "halo dari b" } });
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __shown: { title: string }[] }).__shown.length), {
      timeout: 15_000,
    })
    .toBeGreaterThan(0);
  const shown = await page.evaluate(() => (window as unknown as { __shown: { title: string }[] }).__shown);
  expect(shown[0].title).toContain(b.username);
  expect(await page.evaluate(() => (window as unknown as { __tones: number }).__tones)).toBeGreaterThan(0);

  // Hide the tab: polling slows down but does not stop.
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { get: () => "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await b.api.post(`/api/rooms/${dm}/messages`, { data: { kind: "text", body: "masih ada?" } });
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __shown: unknown[] }).__shown.length), {
      timeout: 20_000,
    })
    .toBeGreaterThan(1);
});
