/* Beruang service worker: Web Push notifications only (no offline caching). */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Beruang", body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      // Someone is looking at the app right now: the page plays its own sound.
      const focused = windows.find((c) => c.focused && c.visibilityState === "visible");
      if (focused) {
        focused.postMessage({ type: "push", payload: data });
        return;
      }
      await self.registration.showNotification(data.title || "Beruang", {
        body: data.body || "",
        tag: data.tag,
        renotify: true,
        icon: "/icon.png",
        badge: "/icon.png",
        data: { roomId: data.roomId, messageId: data.messageId },
      });
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const roomId = event.notification.data && event.notification.data.roomId;
  const url = roomId ? `/?room=${encodeURIComponent(roomId)}` : "/";
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const app = windows.find((c) => new URL(c.url).origin === self.location.origin);
      if (app) {
        await app.focus();
        app.postMessage({ type: "open-room", roomId });
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});
